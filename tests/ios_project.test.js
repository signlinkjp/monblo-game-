/* iOS packaging checks: the Xcode project, the provisioning/StoreKit values and
   the TestFlight workflow must agree with each other and with the web build.
   Everything here is static (no Xcode needed), so it also runs in CI before the
   archive step. */
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const json = (p) => JSON.parse(read(p));

const BUNDLE_ID = 'jp.signlink.Monblo';
const PRODUCT_ID = 'jp.signlink.Monblo.pro';
const PROFILE = 'MONBLO App Store CI';
const TEAM = 'TGBNH8WJV6';

test('iOS: Info.plist carries the store identity and a portrait-only scene app', () => {
  const plist = read('ios/App/App/Info.plist');
  a.match(plist, /<key>CFBundleDisplayName<\/key>\s*<string>MONBLO!!<\/string>/);
  a.match(plist, /<key>CFBundleIdentifier<\/key>\s*<string>\$\(PRODUCT_BUNDLE_IDENTIFIER\)<\/string>/);
  a.match(plist, /<key>CFBundleShortVersionString<\/key>\s*<string>\$\(MARKETING_VERSION\)<\/string>/);
  a.match(plist, /<key>CFBundleVersion<\/key>\s*<string>\$\(CURRENT_PROJECT_VERSION\)<\/string>/);
  a.match(plist, /<key>UISceneDelegateClassName<\/key>\s*<string>\$\(PRODUCT_MODULE_NAME\)\.SceneDelegate<\/string>/);
  a.match(plist, /<key>UILaunchStoryboardName<\/key>\s*<string>LaunchScreen<\/string>/);
  a.match(plist, /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);
  const orientations = plist.split('<key>UISupportedInterfaceOrientations</key>')[1].split('</array>')[0];
  a.ok(orientations.includes('UIInterfaceOrientationPortrait'), 'portrait');
  a.ok(!orientations.includes('Landscape'), 'no landscape');
  a.ok(!/NS[A-Za-z]+UsageDescription/.test(plist), 'no missing usage strings: the game asks for nothing');
});

test('iOS: the Xcode target builds the confirmed bundle id and version', () => {
  const pbx = read('ios/App/App.xcodeproj/project.pbxproj');
  const ids = pbx.match(new RegExp('PRODUCT_BUNDLE_IDENTIFIER = ' + BUNDLE_ID.replace(/\./g, '\\.') + ';', 'g')) || [];
  a.equal(ids.length, 2, 'Debug + Release');
  a.ok(!/PRODUCT_BUNDLE_IDENTIFIER = (?!.*Monblo)/.test(pbx.replace(/PRODUCT_BUNDLE_IDENTIFIER = ;/g, '')), 'no other bundle id');
  a.equal((pbx.match(/MARKETING_VERSION = 1\.0\.0;/g) || []).length, 2);
  a.equal((pbx.match(/CURRENT_PROJECT_VERSION = 1;/g) || []).length, 2);
  a.match(pbx, /ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;/);
  a.match(pbx, /IPHONEOS_DEPLOYMENT_TARGET = 15\.0;/);
  for (const file of ['AppDelegate.swift', 'SceneDelegate.swift', 'Info.plist', 'Assets.xcassets',
    'Base.lproj/Main.storyboard', 'Base.lproj/LaunchScreen.storyboard']) {
    const name = file.split('/').pop();
    a.ok(pbx.includes(name), 'pbxproj references ' + name);
    a.ok(fs.existsSync(path.join(root, 'ios/App/App', file)), 'exists: ' + file);
  }
});

test('iOS: Swift sources are MONBLO\'s, not a copy of another game', () => {
  const app = read('ios/App/App/AppDelegate.swift');
  a.ok(!/PENTO/i.test(app), 'no PENTO leftovers');
  a.match(app, /@objc\(MonbloStorePlugin\)/);
  a.match(app, /public let jsName = "MonbloStore"/);
  a.match(app, /static let defaultProductId = "jp\.signlink\.Monblo\.pro"/);
  a.match(app, /window\.MONBLONative/);
  a.match(app, /MonbloBridgeViewController/);
  a.match(read('ios/App/App/SceneDelegate.swift'), /MonbloBridgeViewController\(\)/);
  a.match(app, /AVAudioSession/, 'audio session for the silent switch');
  for (const method of ['isPro', 'purchasePro', 'restorePro', 'share', 'haptic', 'previewAvailable', 'previewPro']) {
    a.ok(app.includes(method + ':'), 'bridge method ' + method);
  }
});

test('iOS: StoreKit product id is one value everywhere', () => {
  a.match(read('src/bridge.js'), new RegExp("const PRODUCT_ID = '" + PRODUCT_ID.replace(/\./g, '\\.') + "'"));
  a.match(read('ios/App/App/AppDelegate.swift'), new RegExp('"' + PRODUCT_ID.replace(/\./g, '\\.') + '"'));
  a.equal(json('capacitor.config.json').appId, BUNDLE_ID);
});

test('iOS: app icon set is complete and matches its Contents.json', () => {
  const dir = path.join(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset');
  const contents = JSON.parse(fs.readFileSync(path.join(dir, 'Contents.json'), 'utf8'));
  a.ok(contents.images.length >= 13, '13 entries or more');
  for (const image of contents.images) {
    const file = path.join(dir, image.filename);
    a.ok(fs.existsSync(file), 'icon exists: ' + image.filename);
    const png = fs.readFileSync(file);
    a.equal(png.slice(1, 4).toString(), 'PNG', image.filename + ' is a PNG');
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    const scale = Number(String(image.scale).replace('x', ''));
    const expected = Math.round(Number(image.size.split('x')[0]) * scale);
    a.equal(width, expected, image.filename + ' width');
    a.equal(height, expected, image.filename + ' height');
    // App Store rejects the marketing icon if it has an alpha channel.
    if (image.idiom === 'ios-marketing') {
      a.equal(png[25], 2, 'marketing icon has no alpha (colour type 2 = RGB)');
    }
  }
  const marketing = contents.images.find((i) => i.idiom === 'ios-marketing');
  a.ok(marketing && marketing.filename === 'icon-1024x1024@1x.png');
});

test('iOS: splash images are the dark 2732 square', () => {
  const dir = path.join(root, 'ios/App/App/Assets.xcassets/Splash.imageset');
  const contents = JSON.parse(fs.readFileSync(path.join(dir, 'Contents.json'), 'utf8'));
  a.equal(contents.images.length, 3);
  for (const image of contents.images) {
    const png = fs.readFileSync(path.join(dir, image.filename));
    a.equal(png.readUInt32BE(16), 2732, image.filename + ' width');
    a.equal(png.readUInt32BE(20), 2732, image.filename + ' height');
  }
});

test('iOS: the TestFlight workflow is the PENTO shape with MONBLO values', () => {
  const wf = read('.github/workflows/ios-testflight.yml');
  a.equal(wf, read('docs/ios-testflight.yml'), 'docs copy stays identical');
  a.match(wf, /^name: MONBLO!! iOS TestFlight$/m);
  a.match(wf, /workflow_dispatch:/);
  a.ok(!/^\s*push:/m.test(wf), 'manual only');
  a.match(wf, new RegExp('BUNDLE_ID: ' + BUNDLE_ID.replace(/\./g, '\\.')));
  a.match(wf, /SCHEME: App/);
  a.match(wf, /PROJECT: ios\/App\/App\.xcodeproj/);
  a.match(wf, /runs-on: macos-26/);
  a.match(wf, /npm ci/);
  a.match(wf, /npm test/);
  a.match(wf, /npm run build/);
  a.match(wf, /npx cap sync ios/);
  a.match(wf, /CODE_SIGN_STYLE=Manual/);
  a.match(wf, /PROVISIONING_PROFILE_SPECIFIER="\$IOS_PROVISIONING_PROFILE_NAME"/);
  a.match(wf, /method<\/key><string>app-store-connect<\/string>/);
  a.match(wf, /xcrun altool --upload-app/);
  a.match(wf, /if: \$\{\{ github\.event_name == 'workflow_dispatch' && inputs\.upload == 'yes'/);
  a.ok(wf.includes('IOS_PROVISIONING_PROFILE_NAME   ' + PROFILE), 'profile name documented');
  a.ok(wf.includes(TEAM), 'team id documented');
  a.ok(wf.includes('100 + GITHUB_RUN_NUMBER'), 'build number = run number + 100');
});

test('iOS: docs record the ids that this project actually uses', () => {
  const setup = read('docs/ios-setup.md');
  for (const value of [BUNDLE_ID, PRODUCT_ID, PROFILE, TEAM, '9NQH4S4YRU', 'A4C42KBPB7',
    'f37cd913-712c-4234-9391-b6eb036b717e']) {
    a.ok(setup.includes(value), 'docs/ios-setup.md mentions ' + value);
  }
  const asc = read('docs/app-store-connect-setup.md');
  for (const value of ['MONBLO!!', BUNDLE_ID, 'MONBLO001', '日本語', PRODUCT_ID, '¥200']) {
    a.ok(asc.includes(value), 'docs/app-store-connect-setup.md mentions ' + value);
  }
});

test('D10: no purchase UI or preview switch; native purchase flag disabled', () => {
  const html = read('index.html'), app=read('src/app.js'), swift=read('ios/App/App/AppDelegate.swift');
  a.doesNotMatch(html, /id="(?:proPreviewRow|proPreviewToggle|proGate|homePro)"/);
  a.match(html, /connect-src 'none'/);
  a.doesNotMatch(app, /B\.(?:purchasePro|restorePro|isPro|previewAvailable|previewPro)\(/);
  a.match(swift, /private static let purchasesEnabled = false/);
});
