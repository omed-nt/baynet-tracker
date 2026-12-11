package com.baynet.tracker;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
        name = "TrackingKeepAlive",
        permissions = {
                @Permission(
                        strings = { Manifest.permission.POST_NOTIFICATIONS },
                        alias = "notifications"
                )
        }
)
public class TrackingKeepAlivePlugin extends Plugin {
    private static boolean batteryPromptShown = false;

    @PluginMethod
    public void start(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsPermissionCallback");
            return;
        }
        startServiceInternal(call);
    }

    @PermissionCallback
    private void notificationsPermissionCallback(PluginCall call) {
        startServiceInternal(call);
    }

    private void startServiceInternal(PluginCall call) {
        Context context = getContext();
        requestIgnoreBatteryOptimizationOnce(context);

        Intent intent = new Intent(context, TrackingKeepAliveService.class);
        String title = call.getString("title");
        String message = call.getString("message");
        if (title != null) intent.putExtra(TrackingKeepAliveService.EXTRA_TITLE, title);
        if (message != null) intent.putExtra(TrackingKeepAliveService.EXTRA_MESSAGE, message);

        ContextCompat.startForegroundService(context, intent);
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context context = getContext();
        Intent intent = new Intent(context, TrackingKeepAliveService.class);
        context.stopService(intent);
        call.resolve();
    }

    private void requestIgnoreBatteryOptimizationOnce(Context context) {
        if (batteryPromptShown) return;
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        if (pm != null && !pm.isIgnoringBatteryOptimizations(context.getPackageName())) {
            batteryPromptShown = true;
            try {
                Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                intent.setData(Uri.parse("package:" + context.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
            } catch (Exception ignored) {
                // Abaikan jika perangkat membatasi intent ini
            }
        }
    }
}
