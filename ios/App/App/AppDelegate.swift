import UIKit
import WebKit
import Capacitor
import Foundation
import StoreKit
import AVFoundation

/* MONBLO!! — iOS entry point.
 *
 * Same shape as the other Sign Link games: one Capacitor bridge view controller
 * registers the StoreKit 2 plugin itself, so a missing class is a build error
 * instead of a shop that silently does nothing. The web build
 * (dist/MONBLO.html) knows only `window.MONBLONative` (docs/native-bridge.md);
 * this file injects that object at document start and answers with what Apple
 * says. Entitlement decisions stay in src/app.js and src/bridge.js.
 *
 * Store product: jp.signlink.Monblo.pro (non-consumable, Pro Mode).
 */

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        MonbloAudio.activate()
        MonbloProPreview.migrate()
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        MonbloAudio.deactivate()
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        MonbloAudio.deactivate()
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        MonbloAudio.activate()
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        MonbloAudio.activate()
    }

    func application(_ app: UIApplication, open url: URL,
                     options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity,
                     restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity,
                                                          restorationHandler: restorationHandler)
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}

/* The game's sound is WebAudio; iOS only lets it out of the silent switch with
   a .playback session. .mixWithOthers keeps other audio alive, as the other
   games do. */
enum MonbloAudio {
    static func activate() {
        _ = activateOnce()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.18) { _ = activateOnce() }
    }

    @discardableResult
    static func activateOnce() -> Bool {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
            try session.setActive(true)
            return true
        } catch {
            NSLog("MONBLO: AVAudioSession setup failed: \(error)")
            return false
        }
    }

    static func deactivate() {
        do {
            try AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        } catch {
            NSLog("MONBLO: AVAudioSession deactivate failed: \(error)")
        }
    }
}

/// The bridge this app actually runs. SceneDelegate makes it the root.
final class MonbloBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(MonbloStorePlugin())

        guard let web = webView else { return }
        // The game implements its own pinch/zoom and scrolling. Only the
        // WKWebView scroll view has to stop competing with it.
        web.scrollView.pinchGestureRecognizer?.isEnabled = false
        web.scrollView.bounces = false
        web.scrollView.alwaysBounceVertical = false
        web.pageZoom = 1.0
        web.allowsLinkPreview = false
        web.allowsBackForwardNavigationGestures = false
        if #available(iOS 16.4, *) {
            web.isInspectable = false
        }
        #if DEBUG
        if #available(iOS 16.4, *) { web.isInspectable = true }
        #endif
        // window.MONBLONative must exist before src/bridge.js runs.
        web.configuration.userContentController.addUserScript(MonbloNativeBridge.userScript())
    }
}

/* window.MONBLONative — the only door between the page and StoreKit.
   Every method returns a Promise so src/bridge.js can normalise one shape. */
enum MonbloNativeBridge {
    static let version = "ios-1.0.0"

    static func userScript() -> WKUserScript {
        let js = """
        (function () {
          if (window.MONBLONative) { return; }
          var VERSION = '\(version)';
          function plugin() {
            var cap = window.Capacitor;
            return (cap && cap.Plugins && cap.Plugins.MonbloStore) ? cap.Plugins.MonbloStore : null;
          }
          function call(name, args) {
            var p = plugin();
            if (!p || typeof p[name] !== 'function') {
              return Promise.reject(new Error('store unavailable'));
            }
            try { return Promise.resolve(p[name](args || {})); }
            catch (e) { return Promise.reject(e); }
          }
          function isProAnswer(r) {
            return !!(r && (r.entitled === true || r.pro === true));
          }
          function purchaseAnswer(r) {
            if (isProAnswer(r)) { return { ok: true, pro: true, reason: 'purchased' }; }
            var status = (r && r.status) || 'failed';
            if (status === 'cancelled' || status === 'cancel') {
              return { ok: false, pro: false, reason: 'cancel' };
            }
            if (status === 'pending') { return { ok: false, pro: false, reason: 'pending' }; }
            if (status === 'unavailable') {
              return { ok: false, pro: false, reason: 'unavailable',
                       message: (r && r.message) || 'store product not available' };
            }
            return { ok: false, pro: false,
                     reason: (r && (r.reason || r.diag)) || status,
                     message: (r && r.message) || '' };
          }
          function failure(e) {
            return { ok: false, pro: false, reason: 'error',
                     message: String((e && e.message) || e || '') };
          }
          window.MONBLONative = {
            version: VERSION,
            isPro: function () {
              return call('entitlement').then(isProAnswer).catch(function () { return false; });
            },
            getPro: function () { return window.MONBLONative.isPro(); },
            purchasePro: function (id) {
              return call('purchase', { id: id || '' }).then(purchaseAnswer).catch(failure);
            },
            restorePro: function () {
              return call('restore').then(purchaseAnswer).catch(failure);
            },
            previewAvailable: function () {
              return call('previewState').then(function (r) {
                return !!(r && r.available);
              }).catch(function () { return false; });
            },
            previewPro: function (on) {
              return call('preview', { enabled: !!on }).then(function (r) {
                return !!(r && r.pro);
              }).catch(function () { return false; });
            },
            share: function (text, url) {
              return call('share', { text: text || '', url: url || '' }).then(function () {
                return true;
              }).catch(function () { return false; });
            },
            haptic: function (pattern) {
              try {
                call('haptic', { pattern: String(pattern === undefined ? '' : pattern) })
                  .catch(function () {});
              } catch (e) { /* never throw into the game loop */ }
              return true;
            }
          };
        })();
        """
        return WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }
}

/* MONBLO!! PRO — one non-consumable through StoreKit 2.
 * The plugin reports store facts only. It never decides what a failed purchase
 * means for the UI, and a purchase that Apple did not verify never unlocks. */
@objc(MonbloStorePlugin)
public class MonbloStorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MonbloStorePlugin"
    public let jsName = "MonbloStore"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getProducts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "entitlement", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "previewState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "preview", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "haptic", returnType: CAPPluginReturnPromise)
    ]

    static let defaultProductId = "jp.signlink.Monblo.pro"
    private static let purchasesEnabled = false // D10: free single-mode release

    private var updatesTask: Task<Void, Never>?

    override public func load() {
        guard Self.purchasesEnabled else { return }
        guard #available(iOS 15.0, *) else { return }
        // Transactions that finish outside a purchase call (Ask to Buy, a
        // second device, a renewal) must still be closed and reported.
        updatesTask = Task.detached { [weak self] in
            for await result in Transaction.updates {
                if case .verified(let transaction) = result {
                    await transaction.finish()
                    await MainActor.run { self?.refreshProEntitlement() }
                }
            }
        }
    }

    /// Tells the page what Apple says, after a transaction finished elsewhere.
    private func refreshProEntitlement() {
        guard let bridge = bridge else { return }
        Task {
            let owned = await MonbloStorePlugin.owns(MonbloStorePlugin.defaultProductId)
            MonbloStorePlugin.pushPro(owned, to: bridge)
        }
    }

    deinit {
        updatesTask?.cancel()
    }

    private func productId(_ call: CAPPluginCall) -> String {
        let value = call.getString("id") ?? MonbloStorePlugin.defaultProductId
        return value.isEmpty ? MonbloStorePlugin.defaultProductId : value
    }

    private static func reason(_ error: Error) -> String {
        let text = error.localizedDescription.replacingOccurrences(of: "\n", with: " ")
        return text.isEmpty ? "unknown error" : text
    }

    @objc public func getProducts(_ call: CAPPluginCall) {
        guard Self.purchasesEnabled else { call.resolve(["products": [], "diag": "disabled"]); return }
        guard #available(iOS 15.0, *) else {
            call.reject("SK: needs iOS 15", "SK_IOS", nil)
            return
        }
        let ids = call.getArray("ids", String.self) ?? [MonbloStorePlugin.defaultProductId]
        Task {
            do {
                let products = try await Product.products(for: ids)
                let list: [[String: Any]] = products.map { product in
                    [
                        "id": product.id,
                        "displayName": product.displayName,
                        "description": product.description,
                        "displayPrice": product.displayPrice,
                        "price": "\(product.price)",
                        "currencyCode": product.priceFormatStyle.currencyCode
                    ]
                }
                var answer: [String: Any] = ["products": list, "ids": ids]
                if list.isEmpty {
                    answer["diag"] = "SK: empty"
                    answer["message"] = "SK: empty — App Store returned no product for "
                        + ids.joined(separator: ", ")
                        + ". Create it in App Store Connect and attach it to the app version."
                }
                call.resolve(answer)
            } catch {
                call.reject("SK: \(MonbloStorePlugin.reason(error))", "SK_ERROR", error)
            }
        }
    }

    @objc public func entitlement(_ call: CAPPluginCall) {
        guard Self.purchasesEnabled else { call.resolve(["entitled": false, "diag": "disabled"]); return }
        guard #available(iOS 15.0, *) else {
            call.resolve(["entitled": false, "diag": "SK: needs iOS 15"])
            return
        }
        let id = productId(call)
        Task {
            let owned = await MonbloStorePlugin.owns(id)
            let preview = MonbloProPreview.cachedActive
            call.resolve([
                "entitled": owned || preview,
                "store": owned,
                "preview": preview
            ])
        }
    }

    @objc public func purchase(_ call: CAPPluginCall) {
        guard Self.purchasesEnabled else { call.resolve(["status": "unavailable", "entitled": false, "reason": "disabled"]); return }
        guard #available(iOS 15.0, *) else {
            call.reject("SK: needs iOS 15", "SK_IOS", nil)
            return
        }
        let id = productId(call)
        Task { @MainActor in
            do {
                guard let product = try await Product.products(for: [id]).first else {
                    // A missing product is a fact, not an error: TestFlight
                    // before the In-App Purchase is attached lands here.
                    call.resolve([
                        "status": "unavailable",
                        "entitled": false,
                        "reason": "unavailable",
                        "message": "SK: no product \(id) — create/attach the In-App Purchase in App Store Connect"
                    ])
                    return
                }
                switch try await product.purchase() {
                case .success(let verification):
                    switch verification {
                    case .verified(let transaction):
                        await transaction.finish()
                        MonbloStorePlugin.pushPro(true, to: bridge)
                        call.resolve([
                            "status": "success",
                            "entitled": true,
                            "transactionId": String(transaction.id)
                        ])
                    case .unverified:
                        call.resolve([
                            "status": "failed",
                            "entitled": false,
                            "reason": "unverified",
                            "diag": "SK: unverified transaction"
                        ])
                    }
                case .pending:
                    call.resolve(["status": "pending", "entitled": false])
                case .userCancelled:
                    call.resolve(["status": "cancelled", "entitled": false])
                @unknown default:
                    call.resolve([
                        "status": "failed",
                        "entitled": false,
                        "reason": "unknown",
                        "diag": "SK: unknown purchase result"
                    ])
                }
            } catch {
                call.reject("SK: \(MonbloStorePlugin.reason(error))", "SK_ERROR", error)
            }
        }
    }

    @objc public func restore(_ call: CAPPluginCall) {
        guard Self.purchasesEnabled else { call.resolve(["entitled": false, "diag": "disabled"]); return }
        guard #available(iOS 15.0, *) else {
            call.resolve(["entitled": false, "diag": "SK: needs iOS 15"])
            return
        }
        let id = productId(call)
        Task {
            var syncError: String?
            do {
                try await AppStore.sync()
            } catch {
                syncError = "SK: \(MonbloStorePlugin.reason(error))"
            }
            let owned = await MonbloStorePlugin.owns(id)
            let preview = MonbloProPreview.cachedActive
            var answer: [String: Any] = ["entitled": owned || preview, "store": owned, "preview": preview]
            if let syncError = syncError, !owned {
                answer["diag"] = syncError
            }
            MonbloStorePlugin.pushPro(owned || preview, to: bridge)
            call.resolve(answer)
        }
    }

    /* TestFlight preview (recorded in docs/ios-setup.md):
       while the Pro product does not exist in App Store Connect yet, a
       TestFlight build (sandbox receipt) may show one explicit switch in
       Settings so the endless / time-attack modes can be played before the
       In-App Purchase is approved. A production receipt, or a build where
       Apple already returns the product, never sees it. */
    @objc public func previewState(_ call: CAPPluginCall) {
        guard Self.purchasesEnabled else { call.resolve(["available": false, "enabled": false, "pro": false]); return }
        let id = productId(call)
        Task {
            let state = await MonbloProPreview.currentState(id)
            let owned = await MonbloStorePlugin.owns(id)
            call.resolve([
                "available": state.available,
                "enabled": state.enabled,
                "pro": owned || state.active,
                "store": owned,
                "sandbox": MonbloProPreview.isSandboxReceipt,
                "product": state.product
            ])
        }
    }

    @objc public func preview(_ call: CAPPluginCall) {
        guard Self.purchasesEnabled else { call.resolve(["available": false, "enabled": false, "pro": false]); return }
        let want = call.getBool("enabled") ?? false
        let id = productId(call)
        Task {
            let state = await MonbloProPreview.set(want, productID: id)
            let owned = await MonbloStorePlugin.owns(id)
            let pro = owned || state.active
            MonbloStorePlugin.pushPro(pro, to: bridge)
            call.resolve([
                "available": state.available,
                "enabled": state.enabled,
                "pro": pro,
                "store": owned,
                "sandbox": MonbloProPreview.isSandboxReceipt
            ])
        }
    }

    @objc public func share(_ call: CAPPluginCall) {
        let text = call.getString("text") ?? ""
        let url = call.getString("url") ?? ""
        DispatchQueue.main.async { [weak self] in
            var items: [Any] = []
            if !text.isEmpty { items.append(text) }
            if !url.isEmpty, let link = URL(string: url) { items.append(link) }
            guard !items.isEmpty, let host = self?.bridge?.viewController else {
                call.resolve(["shared": false])
                return
            }
            let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
            if let popover = sheet.popoverPresentationController {
                popover.sourceView = host.view
                popover.sourceRect = CGRect(x: host.view.bounds.midX, y: host.view.bounds.midY,
                                            width: 0, height: 0)
                popover.permittedArrowDirections = []
            }
            host.present(sheet, animated: true) { call.resolve(["shared": true]) }
        }
    }

    @objc public func haptic(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let pattern = call.getString("pattern") ?? ""
            let strong = pattern.contains("2") || pattern.contains("3") || pattern.contains("4")
            let generator = UIImpactFeedbackGenerator(style: strong ? .heavy : .medium)
            generator.prepare()
            generator.impactOccurred()
            call.resolve(["ok": true])
        }
    }

    /* Only verified, non-revoked purchases count. */
    static func owns(_ productID: String) async -> Bool {
        guard #available(iOS 15.0, *) else { return false }
        for await result in Transaction.currentEntitlements {
            guard case .verified(let transaction) = result else { continue }
            if transaction.productID == productID && transaction.revocationDate == nil {
                return true
            }
        }
        return false
    }

    static func pushPro(_ pro: Bool, to bridge: CAPBridgeProtocol?) {
        let js = "window.MonbloBridge && window.MonbloBridge.setPro(\(pro ? "true" : "false"))"
        DispatchQueue.main.async {
            let web = (bridge?.viewController as? CAPBridgeViewController)?.webView
            web?.evaluateJavaScript(js, completionHandler: nil)
        }
    }
}

/* The TestFlight-only Pro preview described above. State lives in
   UserDefaults so it survives a relaunch of the same build. */
enum MonbloProPreview {
    struct State {
        var available = false
        var enabled = false
        var active = false
        var product = "unknown"
    }

    /// The tester's switch.
    static let key = "monblo.proPreview"
    /// What the last real product lookup saw ("missing" caches as true).
    static let missingKey = "monblo.proPreview.productMissing"

    static var isSandboxReceipt: Bool {
        Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt"
    }

    static var isEnabled: Bool { UserDefaults.standard.bool(forKey: key) }

    /// Answered from the last lookup so a launch never waits on the network.
    static var cachedActive: Bool {
        isSandboxReceipt && isEnabled && UserDefaults.standard.bool(forKey: missingKey)
    }

    /// A build that was updated from an earlier test build starts clean.
    static func migrate() {
        guard !isSandboxReceipt else { return }
        UserDefaults.standard.set(false, forKey: key)
        UserDefaults.standard.set(false, forKey: missingKey)
    }

    static func currentState(_ productID: String) async -> State {
        var state = State()
        state.product = await productPresence(productID)
        if state.product != "unknown" {
            UserDefaults.standard.set(state.product == "missing", forKey: missingKey)
        }
        let exists = state.product == "available"
        state.available = isSandboxReceipt && state.product == "missing"
        state.enabled = isEnabled
        if state.enabled && !state.available {
            // The store now sells the product, or this is not a test build:
            // the preview must not stand in for a purchase any more.
            UserDefaults.standard.set(false, forKey: key)
            state.enabled = false
        }
        state.active = state.enabled && state.available
        if !isSandboxReceipt || exists { state.active = false }
        return state
    }

    static func set(_ on: Bool, productID: String) async -> State {
        var state = await MonbloProPreview.currentState(productID)
        guard on else {
            UserDefaults.standard.set(false, forKey: key)
            state.enabled = false
            state.active = false
            return state
        }
        guard state.available else {
            UserDefaults.standard.set(false, forKey: key)
            state.enabled = false
            state.active = false
            return state
        }
        UserDefaults.standard.set(true, forKey: key)
        state.enabled = true
        state.active = true
        return state
    }

    static func productPresence(_ productID: String) async -> String {
        guard #available(iOS 15.0, *) else { return "unknown" }
        do {
            let products = try await Product.products(for: [productID])
            return products.isEmpty ? "missing" : "available"
        } catch {
            NSLog("MONBLO: product lookup failed: \(error)")
            return "unknown"
        }
    }
}
