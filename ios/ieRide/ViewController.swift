import UIKit
import WebKit
import CoreLocation

class ViewController: UIViewController, WKNavigationDelegate, CLLocationManagerDelegate {
    private let defaultURL = "https://ieride.apps.iecloudbase.com/"
    private var webView: WKWebView!
    private let locationManager = CLLocationManager()
    var pendingDeepLink: URL?

    override func viewDidLoad() {
        super.viewDidLoad()
        locationManager.delegate = self
        locationManager.requestWhenInUseAuthorization()

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.navigationDelegate = self
        view.addSubview(webView)

        if let link = pendingDeepLink {
            pendingDeepLink = nil
            openDeepLink(link)
        } else if let url = URL(string: defaultURL) {
            webView.load(URLRequest(url: url))
        }
    }

    func openDeepLink(_ url: URL) {
        if url.scheme == "ieride",
           let comps = URLComponents(url: url, resolvingAgainstBaseURL: false),
           let path = comps.queryItems?.first(where: { $0.name == "path" })?.value {
            let cleanBase = defaultURL.hasSuffix("/") ? String(defaultURL.dropLast()) : defaultURL
            let cleanPath = path.hasPrefix("/") ? path : "/\(path)"
            if let target = URL(string: cleanBase + cleanPath) {
                webView?.load(URLRequest(url: target))
                return
            }
        }
        webView?.load(URLRequest(url: url))
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if let url = navigationAction.request.url,
           let scheme = url.scheme,
           scheme == "tel" || scheme == "mailto" {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }
}
