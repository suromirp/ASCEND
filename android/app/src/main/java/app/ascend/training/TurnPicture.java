package app.ascend.training;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

import androidx.core.graphics.PathParser;

// The arrow of a turn as a picture for the notification. The shapes come from the web app (guideLook.ts), so the
// notification shows the same arrows as the screen.
final class TurnPicture {
    static final class Sign {
        final String d;
        final boolean mirrored;

        Sign(String d, boolean mirrored) {
            this.d = d;
            this.mirrored = mirrored;
        }
    }

    private static final int VIEW = 24;
    private static final int SMALL_PX = 96;
    private static final int LARGE_PX = 256;

    /** White on nothing: Android colours the small icon itself. */
    static Bitmap small(Sign sign) { return draw(sign, SMALL_PX, 1, 0, Color.WHITE); }

    static Bitmap tile(Sign sign, int ground, int ink) { return draw(sign, LARGE_PX, 0.72f, ground, ink); }

    /** The dot on the line of the route: where you are. */
    static Bitmap dot(int ground, int ink) {
        Bitmap out = Bitmap.createBitmap(SMALL_PX, SMALL_PX, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(ground);
        canvas.drawCircle(SMALL_PX / 2f, SMALL_PX / 2f, SMALL_PX / 2f, paint);
        paint.setColor(ink);
        canvas.drawCircle(SMALL_PX / 2f, SMALL_PX / 2f, SMALL_PX * 0.3f, paint);
        return out;
    }

    private static Bitmap draw(Sign sign, int px, float share, int ground, int ink) {
        Bitmap out = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        if (ground != 0) {
            paint.setColor(ground);
            canvas.drawRoundRect(new RectF(0, 0, px, px), px * 0.22f, px * 0.22f, paint);
        }
        // RuntimeException on an unreadable shape: the caller goes on without a picture.
        Path path = PathParser.createPathFromPathData(sign.d);
        float scale = px * share / VIEW;
        canvas.translate(px / 2f, px / 2f);
        canvas.scale(sign.mirrored ? -scale : scale, scale);
        canvas.translate(-VIEW / 2f, -VIEW / 2f);
        paint.setColor(ink);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(2.6f);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
        canvas.drawPath(path, paint);
        return out;
    }

    private TurnPicture() { }
}
