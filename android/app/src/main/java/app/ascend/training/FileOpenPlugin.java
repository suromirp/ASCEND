package app.ascend.training;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;

// Offers a file from the app's cache folder to another app (src/integrations/fileSender.ts), for example a GPX file
// of a suggested loop to your watch's app. Always through Android's chooser, so you pick; a default app does not
// skip the list. The list holds apps that open the file (ACTION_VIEW, with the given type and the general types)
// and apps that take it through share (ACTION_SEND). Read permission on this one file only, through the
// FileProvider in the manifest (res/xml/file_paths.xml: the cache folder). No network, no new permission.
@CapacitorPlugin(name = "FileOpen")
public class FileOpenPlugin extends Plugin {
    private static final String[] GENERIC_TYPES = { "application/octet-stream", "application/xml", "text/xml" };

    @PluginMethod
    public void open(PluginCall call) {
        String path = call.getString("path");
        String mimeType = call.getString("mimeType");
        String title = call.getString("title", "");
        if (path == null || mimeType == null || path.contains("..")) {
            call.reject("path en mimeType zijn nodig");
            return;
        }
        try {
            File cache = getContext().getCacheDir();
            File file = new File(cache, path);
            if (!file.getCanonicalPath().startsWith(cache.getCanonicalPath() + File.separator) || !file.isFile()) {
                call.reject("bestand niet gevonden");
                return;
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            ClipData clip = ClipData.newRawUri(file.getName(), uri);

            Intent view = viewIntent(uri, mimeType, clip);
            Intent[] alternates = new Intent[GENERIC_TYPES.length + 1];
            for (int i = 0; i < GENERIC_TYPES.length; i++) alternates[i] = viewIntent(uri, GENERIC_TYPES[i], clip);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mimeType);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.setClipData(clip);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            alternates[GENERIC_TYPES.length] = send;

            Intent chooser = Intent.createChooser(view, title);
            chooser.putExtra(Intent.EXTRA_ALTERNATE_INTENTS, alternates);
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);
            call.resolve(new JSObject());
        } catch (Exception e) {
            call.reject("openen lukte niet", e);
        }
    }

    private static Intent viewIntent(Uri uri, String type, ClipData clip) {
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, type);
        intent.setClipData(clip);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return intent;
    }
}
