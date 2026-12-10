import UIKit
import Capacitor

/// Capacitor's bridge view controller plus the app's local plugins (SharedFile).
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(SharedFilePlugin())
    }
}
