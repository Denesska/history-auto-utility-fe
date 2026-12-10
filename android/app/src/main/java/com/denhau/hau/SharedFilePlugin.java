package com.denhau.hau;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Tiny in-app Capacitor plugin that hands a file shared INTO the app (ACTION_SEND with EXTRA_STREAM,
 * e.g. the MyBMW charging export) to the web layer. MainActivity calls {@link #ingest} with the
 * content URI; the file is copied to the app cache (the URI grant only lives as long as the
 * activity receives it). The web layer pulls it with {@code getPendingFile()} on startup and is
 * also told about warm-start shares through the {@code sharedFile} event. The pending file is
 * cleared once consumed. Registered in MainActivity (local plugin, no npm package).
 */
@CapacitorPlugin(name = "SharedFile")
public class SharedFilePlugin extends Plugin {

    static final long MAX_BYTES = 5L * 1024 * 1024; // 5 MB guard

    // Pending share, kept static: on a cold start the intent is ingested before the plugin instance exists.
    private static File pendingFile;
    private static String pendingName;
    private static String pendingMime;
    private static boolean pendingTooLarge;
    private static boolean pendingInvalid;

    private static SharedFilePlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    /** Copies the shared content URI into the app cache and (on warm start) tells the web layer. */
    static synchronized void ingest(Context context, Uri uri, String mimeType) {
        clearPending();
        String name = displayName(context.getContentResolver(), uri);
        pendingName = name;
        pendingMime = mimeType;
        try (InputStream in = context.getContentResolver().openInputStream(uri)) {
            if (in == null) {
                return;
            }
            File dir = new File(context.getCacheDir(), "shared");
            if (!dir.exists() && !dir.mkdirs()) {
                return;
            }
            File out = new File(dir, name);
            long total = 0;
            byte[] buf = new byte[16 * 1024];
            try (FileOutputStream fos = new FileOutputStream(out)) {
                int n;
                while ((n = in.read(buf)) != -1) {
                    total += n;
                    if (total > MAX_BYTES) {
                        break;
                    }
                    fos.write(buf, 0, n);
                }
            }
            if (total > MAX_BYTES) {
                //noinspection ResultOfMethodCallIgnored
                out.delete();
                pendingTooLarge = true;
            } else if (!looksLikeSpreadsheet(name, out)) {
                //noinspection ResultOfMethodCallIgnored
                out.delete();
                pendingInvalid = true;
            } else {
                pendingFile = out;
            }
        } catch (IOException | SecurityException e) {
            clearPending();
            return;
        }
        if (instance != null) {
            instance.notifyListeners("sharedFile", new JSObject(), true);
        }
    }

    private static String displayName(ContentResolver resolver, Uri uri) {
        String name = null;
        try (Cursor c = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                name = c.getString(0);
            }
        } catch (Exception ignored) {
            // fall back to the last path segment below
        }
        if (name == null || name.trim().isEmpty()) {
            name = uri.getLastPathSegment();
        }
        if (name == null || name.trim().isEmpty()) {
            name = "shared.xlsx";
        }
        // The name is only used for a cache file and the File object in the web layer.
        return name.replaceAll("[\\\\/:*?\"<>|]", "_");
    }

    /** Name ends with .xlsx/.xls, or the first bytes are a ZIP (xlsx) / OLE (xls) signature. */
    private static boolean looksLikeSpreadsheet(String name, File file) {
        String lower = name.toLowerCase(java.util.Locale.ROOT);
        if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
            return true;
        }
        byte[] head = new byte[4];
        try (FileInputStream in = new FileInputStream(file)) {
            if (in.read(head) != 4) {
                return false;
            }
        } catch (IOException e) {
            return false;
        }
        boolean zip = head[0] == 'P' && head[1] == 'K' && head[2] == 3 && head[3] == 4;
        boolean ole = (head[0] & 0xFF) == 0xD0 && (head[1] & 0xFF) == 0xCF
            && (head[2] & 0xFF) == 0x11 && (head[3] & 0xFF) == 0xE0;
        return zip || ole;
    }

    private static void clearPending() {
        if (pendingFile != null) {
            //noinspection ResultOfMethodCallIgnored
            pendingFile.delete();
        }
        pendingFile = null;
        pendingName = null;
        pendingMime = null;
        pendingTooLarge = false;
        pendingInvalid = false;
    }

    /** Resolves {@code {}} when nothing is pending, {@code {name, tooLarge}} when over 5 MB, else {name, mimeType, base64}. */
    @PluginMethod
    public void getPendingFile(PluginCall call) {
        JSObject result = new JSObject();
        synchronized (SharedFilePlugin.class) {
            if (pendingInvalid) {
                result.put("name", pendingName);
                result.put("invalid", true);
                clearPending();
            } else if (pendingTooLarge) {
                result.put("name", pendingName);
                result.put("tooLarge", true);
                clearPending();
            } else if (pendingFile != null) {
                try {
                    result.put("name", pendingName);
                    result.put("mimeType", pendingMime);
                    result.put("base64", readBase64(pendingFile));
                } catch (IOException e) {
                    result = new JSObject();
                }
                clearPending();
            }
        }
        call.resolve(result);
    }

    private static String readBase64(File file) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream((int) file.length());
        try (FileInputStream in = new FileInputStream(file)) {
            byte[] buf = new byte[16 * 1024];
            int n;
            while ((n = in.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
        }
        return Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
    }
}
