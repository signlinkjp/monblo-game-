// Some CI containers have no /etc/passwd entry for the current uid, which makes
// node's os.userInfo() throw ENOENT and breaks the Capacitor CLI at import time.
// Preload this with `node -r ./tools/cap-shim.cjs ...` when that happens.
const os = require('node:os');
const real = os.userInfo;
os.userInfo = (...args) => {
  try {
    return real(...args);
  } catch {
    return {
      uid: process.getuid ? process.getuid() : 0,
      gid: process.getgid ? process.getgid() : 0,
      username: process.env.USER || 'ci',
      homedir: process.env.HOME || '/root',
      shell: '/bin/sh',
    };
  }
};
