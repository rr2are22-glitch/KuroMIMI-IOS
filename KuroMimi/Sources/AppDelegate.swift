import UIKit
import AVFoundation

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    private let server = LocalAssetServer()
    private let store = StateStore()
    private var browserVC: BrowserViewController?

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        configureAudioSession()
        _ = server.start()

        let vc = BrowserViewController(server: server, store: store)
        browserVC = vc

        let win = UIWindow(frame: UIScreen.main.bounds)
        win.rootViewController = vc
        win.makeKeyAndVisible()
        window = win
        return true
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        server.ensureRunning()
        configureAudioSession()
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        browserVC?.saveSessionNow()
    }

    func applicationWillTerminate(_ application: UIApplication) {
        browserVC?.saveSessionNow()
        server.stop()
    }

    private func configureAudioSession() {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [])
            try session.setActive(true)
        } catch {
            // Non-fatal audio session setup error
        }
    }
}
