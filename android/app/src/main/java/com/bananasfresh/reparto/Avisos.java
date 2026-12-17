package com.bananasfresh.reparto;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;

/** Canales de notificación de la app. El sonido de un canal no se puede cambiar: si cambia el tono, sube la versión del id. */
public final class Avisos {
    public static final String CANAL_PEDIDOS = "pedidos-nuevos-v1";
    public static final String CANAL_GENERAL = "avisos-v1";
    /** Id fijo de la notificación de pedido nuevo: una sola a la vez, que se sustituye. */
    public static final int ID_PEDIDO = 4201;

    private Avisos() {}

    public static void crearCanales(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        Uri tono = Uri.parse("android.resource://" + ctx.getPackageName() + "/" + R.raw.pedido_nuevo);
        AudioAttributes audio = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build();
        NotificationChannel pedidos = new NotificationChannel(CANAL_PEDIDOS, "Pedidos nuevos", NotificationManager.IMPORTANCE_HIGH);
        pedidos.setDescription("Suena con la canción de banana's hasta que abras el aviso.");
        pedidos.setSound(tono, audio);
        pedidos.enableVibration(true);
        pedidos.setVibrationPattern(new long[] {0, 400, 200, 400, 200, 400});
        pedidos.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(pedidos);

        NotificationChannel general = new NotificationChannel(CANAL_GENERAL, "Avisos del reparto", NotificationManager.IMPORTANCE_DEFAULT);
        general.setDescription("Cambios en tus pedidos.");
        nm.createNotificationChannel(general);
    }
}
