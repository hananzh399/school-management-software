package com.hananzh.school;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;

/**
 * Sends an image straight to WhatsApp (no chooser, nothing saved to the gallery).
 *
 * JS:  Capacitor.Plugins.SoftSchoolWhatsApp.shareImage({ uri, text, mime, phone })
 *   uri   file:// URI returned by @capacitor/filesystem writeFile (cache directory)
 *   text  optional caption
 *   mime  optional, default image/png
 *   phone optional, digits with country code: opens that chat directly (works on most WhatsApp versions)
 *
 * Rejects with code NOT_INSTALLED when neither WhatsApp nor WhatsApp Business is installed;
 * the web side then falls back to the normal Android share sheet.
 */
@CapacitorPlugin(name = "SoftSchoolWhatsApp")
public class SoftSchoolWhatsAppPlugin extends Plugin {

    private static final String[] PACKAGES = { "com.whatsapp", "com.whatsapp.w4b" };

    @PluginMethod
    public void shareImage(PluginCall call) {
        String uriStr = call.getString("uri");
        if (uriStr == null || uriStr.isEmpty()) {
            call.reject("uri is required");
            return;
        }
        String text = call.getString("text", "");
        String mime = call.getString("mime", "image/png");
        String phone = call.getString("phone", "");

        Uri content;
        try {
            String path = Uri.parse(uriStr).getPath();
            if (path == null) throw new IllegalArgumentException("bad uri");
            File file = new File(path);
            content = FileProvider.getUriForFile(
                getContext(), getContext().getPackageName() + ".fileprovider", file);
        } catch (Exception e) {
            call.reject("Could not open the image file: " + e.getMessage());
            return;
        }

        String digits = phone == null ? "" : phone.replaceAll("[^0-9]", "");

        for (String pkg : PACKAGES) {
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType(mime == null || mime.isEmpty() ? "image/png" : mime);
            intent.putExtra(Intent.EXTRA_STREAM, content);
            if (text != null && !text.isEmpty()) intent.putExtra(Intent.EXTRA_TEXT, text);
            if (!digits.isEmpty()) intent.putExtra("jid", digits + "@s.whatsapp.net");
            intent.setPackage(pkg);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try {
                getActivity().startActivity(intent);
                JSObject ret = new JSObject();
                ret.put("shared", true);
                ret.put("package", pkg);
                call.resolve(ret);
                return;
            } catch (ActivityNotFoundException ignored) {
                // try the next WhatsApp flavour
            } catch (Exception e) {
                call.reject("Could not open WhatsApp: " + e.getMessage());
                return;
            }
        }
        call.reject("WhatsApp is not installed", "NOT_INSTALLED");
    }
}
