import Foundation
import Capacitor

extension Notification.Name {
    static let hauSharedFileReceived = Notification.Name("hauSharedFileReceived")
}

/// Holds a file shared INTO the app (share sheet / "Open in", e.g. the MyBMW charging export).
/// SceneDelegate calls `ingest(url:)`; the web layer pulls it through `SharedFilePlugin`.
final class SharedFileStore {
    static let shared = SharedFileStore()
    static let maxBytes = 5 * 1024 * 1024 // 5 MB guard

    private(set) var pendingURL: URL?
    private(set) var pendingName: String?
    private(set) var pendingTooLarge = false
    private(set) var pendingInvalid = false

    /// Copies the incoming file to tmp (the Inbox copy may be cleaned up by the system) and notifies the plugin.
    func ingest(url: URL) {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        clear()
        let name = url.lastPathComponent
        pendingName = name
        do {
            let size = (try url.resourceValues(forKeys: [.fileSizeKey])).fileSize ?? 0
            if size > SharedFileStore.maxBytes {
                pendingTooLarge = true
            } else if !SharedFileStore.looksLikeSpreadsheet(url) {
                pendingInvalid = true
            } else {
                let dir = FileManager.default.temporaryDirectory.appendingPathComponent("shared", isDirectory: true)
                try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
                let dest = dir.appendingPathComponent(name)
                try? FileManager.default.removeItem(at: dest)
                try FileManager.default.copyItem(at: url, to: dest)
                pendingURL = dest
            }
        } catch {
            clear()
            return
        }
        NotificationCenter.default.post(name: .hauSharedFileReceived, object: nil)
    }

    /// Name ends with .xlsx/.xls, or the first bytes are a ZIP (xlsx) / OLE (xls) signature.
    static func looksLikeSpreadsheet(_ url: URL) -> Bool {
        let ext = url.pathExtension.lowercased()
        if ext == "xlsx" || ext == "xls" { return true }
        guard let h = try? FileHandle(forReadingFrom: url) else { return false }
        defer { try? h.close() }
        guard let head = try? h.read(upToCount: 4), head.count == 4 else { return false }
        let b = [UInt8](head)
        return b == [0x50, 0x4B, 0x03, 0x04] || b == [0xD0, 0xCF, 0x11, 0xE0]
    }

    func clear() {
        if let u = pendingURL { try? FileManager.default.removeItem(at: u) }
        pendingURL = nil
        pendingName = nil
        pendingTooLarge = false
        pendingInvalid = false
    }
}

/// Local Capacitor plugin (no npm package). JS API identical to the Android one:
/// `getPendingFile()` -> `{}` | `{ name, tooLarge }` | `{ name, invalid }` | `{ name, mimeType, base64 }`, plus a `sharedFile` event.
/// Registered in MainViewController.
@objc(SharedFilePlugin)
public class SharedFilePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SharedFilePlugin"
    public let jsName = "SharedFile"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getPendingFile", returnType: CAPPluginReturnPromise)
    ]

    public override func load() {
        NotificationCenter.default.addObserver(
            self, selector: #selector(onShared), name: .hauSharedFileReceived, object: nil)
    }

    @objc private func onShared() {
        notifyListeners("sharedFile", data: [:], retainUntilConsumed: true)
    }

    @objc func getPendingFile(_ call: CAPPluginCall) {
        let store = SharedFileStore.shared
        if store.pendingInvalid {
            call.resolve(["name": store.pendingName ?? "", "invalid": true])
            store.clear()
            return
        }
        if store.pendingTooLarge {
            call.resolve(["name": store.pendingName ?? "", "tooLarge": true])
            store.clear()
            return
        }
        guard let url = store.pendingURL, let data = try? Data(contentsOf: url) else {
            call.resolve([:])
            store.clear()
            return
        }
        let name = store.pendingName ?? "shared.xlsx"
        let mime = url.pathExtension.lowercased() == "xls"
            ? "application/vnd.ms-excel"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        call.resolve(["name": name, "mimeType": mime, "base64": data.base64EncodedString()])
        store.clear()
    }
}
