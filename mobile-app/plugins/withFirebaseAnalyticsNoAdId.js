// iOS: Firebase Analytics'i reklam kimliği (IDFA) olmadan kurar.
// @react-native-firebase/analytics 23.x kendi Expo eklentisini içermediği için
// Podfile'ın başına $RNFirebaseAnalyticsWithoutAdIdSupport = true satırını ekler.
// Böylece AdSupport kullanılmaz ve App Tracking Transparency izni gerekmez.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const LINE = '$RNFirebaseAnalyticsWithoutAdIdSupport = true';

module.exports = function withFirebaseAnalyticsNoAdId(config) {
  return withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const podfile = path.join(cfg.modRequest.platformProjectRoot, 'Podfile');
      if (fs.existsSync(podfile)) {
        const contents = fs.readFileSync(podfile, 'utf8');
        if (!contents.includes(LINE)) {
          fs.writeFileSync(podfile, `${LINE}\n${contents}`);
        }
      }
      return cfg;
    },
  ]);
};
