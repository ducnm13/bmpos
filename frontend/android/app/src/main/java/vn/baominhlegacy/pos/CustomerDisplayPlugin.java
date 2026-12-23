package vn.baominhlegacy.pos;

import android.app.Presentation;
import android.content.Context;
import android.graphics.Color;
import android.hardware.display.DisplayManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Display;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Hiển thị trang /customer (món đã chọn + QR thanh toán) trên màn hình phụ
 * của máy POS Android 2 màn hình, dùng Android Presentation API.
 *
 * Trên máy 1 màn hình (LDPlayer) plugin trả về available=false; khi đó có thể
 * mở /customer trên trình duyệt hoặc một thiết bị/giả lập thứ hai để thử.
 */
@CapacitorPlugin(name = "CustomerDisplay")
public class CustomerDisplayPlugin extends Plugin {
    private static final String TAG = "CustomerDisplay";

    private DisplayManager displayManager;
    private DisplayManager.DisplayListener displayListener;
    private CustomerPresentation presentation;
    private int presentationDisplayId = -1;
    private String lastUrl = "";
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        super.load();
        DisplayManager manager = getDisplayManager();
        if (manager == null) return;
        displayListener = new DisplayManager.DisplayListener() {
            @Override
            public void onDisplayAdded(int displayId) {
                maybeShowLastUrl();
            }

            @Override
            public void onDisplayRemoved(int displayId) {
                mainHandler.post(() -> {
                    if (presentation != null && presentationDisplayId == displayId) {
                        dismissPresentation();
                    }
                });
            }

            @Override
            public void onDisplayChanged(int displayId) {
                // Kích thước/mật độ màn phụ thay đổi: WebView tự cập nhật theo Presentation.
            }
        };
        manager.registerDisplayListener(displayListener, mainHandler);
    }

    @Override
    protected void handleOnDestroy() {
        if (displayManager != null && displayListener != null) {
            try {
                displayManager.unregisterDisplayListener(displayListener);
            } catch (Exception ignored) {
            }
        }
        dismissPresentation();
        super.handleOnDestroy();
    }

    private DisplayManager getDisplayManager() {
        if (displayManager == null) {
            try {
                displayManager = (DisplayManager) getContext().getSystemService(Context.DISPLAY_SERVICE);
            } catch (Exception ignored) {
            }
        }
        return displayManager;
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(buildStatus());
    }

    @PluginMethod
    public void show(PluginCall call) {
        String requestedUrl = call.getString("url");
        if (requestedUrl == null || requestedUrl.trim().isEmpty()) {
            call.reject("Thiếu địa chỉ trang màn hình khách.", "invalid_url");
            return;
        }
        final String url = requestedUrl.trim();
        lastUrl = url;
        mainHandler.post(() -> {
            Display display = findSecondaryDisplay();
            if (display == null) {
                call.resolve(buildStatus());
                return;
            }
            if (presentation != null
                    && presentation.isShowing()
                    && presentationDisplayId == display.getDisplayId()) {
                call.resolve(buildStatus());
                return;
            }
            try {
                showPresentation(url, display);
                call.resolve(buildStatus());
            } catch (Exception error) {
                call.reject(
                        "Không mở được màn hình khách: " + error.getMessage(),
                        "show_failed");
            }
        });
    }

    @PluginMethod
    public void hide(PluginCall call) {
        lastUrl = "";
        mainHandler.post(() -> {
            dismissPresentation();
            call.resolve(buildStatus());
        });
    }

    private void maybeShowLastUrl() {
        if (lastUrl == null || lastUrl.isEmpty() || presentation != null) return;
        mainHandler.post(() -> {
            if (presentation != null || lastUrl.isEmpty()) return;
            Display display = findSecondaryDisplay();
            if (display == null) return;
            try {
                showPresentation(lastUrl, display);
            } catch (Exception ignored) {
            }
        });
    }

    private void showPresentation(String url, Display display) {
        dismissPresentation();
        final CustomerPresentation next = new CustomerPresentation(getActivity(), display, url);
        next.setOnDismissListener(dialog -> {
            if (presentation == next) {
                presentation = null;
                presentationDisplayId = -1;
            }
        });
        next.show();
        presentation = next;
        presentationDisplayId = display.getDisplayId();
    }

    private void dismissPresentation() {
        if (presentation != null) {
            CustomerPresentation current = presentation;
            presentation = null;
            presentationDisplayId = -1;
            try {
                current.dismiss();
            } catch (Exception ignored) {
            }
        }
    }

    private Display findSecondaryDisplay() {
        DisplayManager manager = getDisplayManager();
        if (manager == null) return null;
        Display[] displays = manager.getDisplays();
        Display fallback = null;
        for (Display display : displays) {
            if (display == null) continue;
            int id = display.getDisplayId();
            if (id == Display.DEFAULT_DISPLAY) continue;
            int flags = display.getFlags();
            if ((flags & Display.FLAG_PRIVATE) != 0) continue;
            if (display.getState() == Display.STATE_OFF) continue;
            if ((flags & Display.FLAG_PRESENTATION) != 0) return display;
            if (fallback == null) fallback = display;
        }
        return fallback;
    }

    private JSObject buildStatus() {
        JSObject result = new JSObject();
        Display display = findSecondaryDisplay();
        boolean showing = presentation != null && presentation.isShowing();
        result.put("available", display != null || showing);
        result.put("presenting", showing);
        result.put("shown", showing);
        result.put(
                "displayId",
                showing
                        ? presentationDisplayId
                        : (display != null ? display.getDisplayId() : -1));
        return result;
    }

    private static class CustomerPresentation extends Presentation {
        private final String startUrl;
        private WebView webView;

        CustomerPresentation(Context outerContext, Display display, String url) {
            super(outerContext, display);
            this.startUrl = url;
        }

        @Override
        protected void onCreate(Bundle savedInstanceState) {
            super.onCreate(savedInstanceState);
            Window window = getWindow();
            if (window != null) {
                window.setFlags(
                        WindowManager.LayoutParams.FLAG_FULLSCREEN,
                        WindowManager.LayoutParams.FLAG_FULLSCREEN);
                window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }

            webView = new WebView(getContext());
            webView.setBackgroundColor(Color.parseColor("#082758"));
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);

            WebSettings settings = webView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setLoadWithOverviewMode(true);
            settings.setUseWideViewPort(true);
            settings.setSupportZoom(false);
            settings.setBuiltInZoomControls(false);
            settings.setMediaPlaybackRequiresUserGesture(false);

            webView.setWebViewClient(new WebViewClient());
            webView.setWebChromeClient(new WebChromeClient());
            setContentView(webView);
            webView.loadUrl(startUrl);
        }

        @Override
        protected void onStart() {
            super.onStart();
            if (webView != null) {
                try {
                    webView.onResume();
                } catch (Exception ignored) {
                }
            }
        }

        @Override
        protected void onStop() {
            if (webView != null) {
                try {
                    webView.onPause();
                } catch (Exception ignored) {
                }
            }
            super.onStop();
        }

        @Override
        public void dismiss() {
            if (webView != null) {
                WebView current = webView;
                webView = null;
                try {
                    current.stopLoading();
                    current.loadUrl("about:blank");
                    current.destroy();
                } catch (Exception ignored) {
                }
            }
            super.dismiss();
        }
    }
}
