module.exports = () => ({
  type: "watch",
  name: "OpenBotWatch",
  displayName: "LucidBot",
  bundleIdentifier: ".watchkitapp",
  deploymentTarget: "10.0",
  icon: "../../assets/icons/app-icon.png",
  frameworks: ["WatchConnectivity", "WidgetKit", "AVFoundation"],
  entitlements: {
    "com.apple.security.application-groups": ["group.io.github.shamikhbal.lucidbot.mobile"],
    "keychain-access-groups": ["$(AppIdentifierPrefix)io.github.shamikhbal.lucidbot.mobile.watch"],
  },
  colors: {
    $accent: "#FFFFFF",
  },
});
