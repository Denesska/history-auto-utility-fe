import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = MainViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)

        // Cold start via share sheet / "Open in": the file arrives with the connection options.
        handleSharedFiles(connectionOptions.urlContexts)
    }

    /// Spreadsheet files shared into the app (MyBMW charging export) go to SharedFileStore -> SharedFile plugin.
    /// Returns true when at least one file URL was consumed.
    @discardableResult
    private func handleSharedFiles(_ contexts: Set<UIOpenURLContext>) -> Bool {
        var handled = false
        for ctx in contexts where ctx.url.isFileURL {
            SharedFileStore.shared.ingest(url: ctx.url)
            handled = true
        }
        return handled
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        // Warm start via share sheet / "Open in".
        if handleSharedFiles(URLContexts) { return }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
