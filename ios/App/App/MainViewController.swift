import UIKit
import Capacitor

/// Capacitor's bridge view controller plus the app's local plugins (SharedFile, AppleSignIn).
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(SharedFilePlugin())
        bridge?.registerPluginInstance(AppleSignInPlugin())
    }
}
