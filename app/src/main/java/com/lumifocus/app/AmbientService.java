package com.lumifocus.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.IBinder;
import android.os.PowerManager;
import java.io.IOException;

public final class AmbientService extends Service {
    private AudioManager audio;
    private AudioFocusRequest focus;
    private MediaPlayer player;
    private String track;
    private boolean ready, focused;
    private float volume;
    private static volatile String activeTrack="";

    public static boolean active() { return !activeTrack.isEmpty(); }
    static String activeTrack() { return activeTrack; }

    static String assetName(String track) {
        return switch (track) {
            case "balanced" -> "Balanced Noise.m4a";
            case "bright" -> "Bright Noise.m4a";
            case "dark" -> "Dark Noise.m4a";
            default -> null;
        };
    }

    public static void sync(Context context) {
        Intent service = new Intent(context,AmbientService.class);
        if (Store.get(context).playingSound()!=null) context.startForegroundService(service);
        else context.stopService(service);
    }

    @Override public int onStartCommand(Intent intent,int flags,int startId) {
        startForeground(3,notification());
        Store store=Store.get(this);
        if (intent!=null&&"stop".equals(intent.getAction())) store.stopSound(null);
        Store.Sound sound=store.playingSound();
        if (sound==null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (focus==null&&!requestFocus()) {
            store.stopSound(sound.track());
            stopSelf();
            return START_NOT_STICKY;
        }
        volume=sound.volume()/100f;
        if (!sound.track().equals(track)) open(sound.track());
        else if (ready) {
            try { player.setVolume(volume,volume); }
            catch (IllegalStateException e) { playbackFailed(); }
        }
        return START_NOT_STICKY;
    }

    private Notification notification() {
        NotificationManager manager=getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel("ambient","背景音乐",NotificationManager.IMPORTANCE_LOW));
        PendingIntent open=PendingIntent.getActivity(this,20,new Intent(this,MainActivity.class).putExtra("openSounds",true),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop=PendingIntent.getService(this,21,new Intent(this,AmbientService.class).setAction("stop"),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this,"ambient").setSmallIcon(R.drawable.ic_notification)
                .setContentTitle("番茄 · 背景音乐").setContentIntent(open).setOnlyAlertOnce(true).setOngoing(true)
                .addAction(new Notification.Action.Builder(null,"停止播放",stop).build()).build();
    }

    private static AudioAttributes attributes() {
        return new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
    }

    private boolean requestFocus() {
        audio=getSystemService(AudioManager.class);
        focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(attributes())
                .setOnAudioFocusChangeListener(change->{
                    focused=change==AudioManager.AUDIOFOCUS_GAIN;
                    if (change==AudioManager.AUDIOFOCUS_LOSS) {
                        Store.get(this).stopSound(null);
                        releasePlayer();
                        stopSelf();
                    } else updatePlayback();
                }).build();
        focused=audio.requestAudioFocus(focus)==AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        return focused;
    }

    private void open(String id) {
        releasePlayer();
        track=id;
        MediaPlayer next=new MediaPlayer();
        player=next;
        try (AssetFileDescriptor file=getAssets().openFd(assetName(id))) {
            next.setAudioAttributes(attributes());
            next.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);
            next.setDataSource(file.getFileDescriptor(),file.getStartOffset(),file.getLength());
            next.setOnPreparedListener(prepared->{
                if (player!=prepared) return;
                ready=true;
                try {
                    prepared.setLooping(true);
                    prepared.setVolume(volume,volume);
                    updatePlayback();
                } catch (IllegalStateException e) { playbackFailed(); }
            });
            next.setOnErrorListener((broken,what,extra)->{
                if (player==broken) playbackFailed();
                return true;
            });
            next.prepareAsync();
        } catch (IOException | RuntimeException e) { playbackFailed(); }
    }

    private void updatePlayback() {
        if (!ready) return;
        try {
            Store.Sound sound=Store.get(this).playingSound();
            if (focused&&sound!=null&&track.equals(sound.track())) {
                player.start();
                activeTrack=track;
            } else {
                if (active()) player.pause();
                activeTrack="";
            }
        } catch (IllegalStateException e) { playbackFailed(); }
    }

    private void playbackFailed() {
        Store store=Store.get(this);
        store.stopSound(track);
        releasePlayer();
        if (store.playingSound()==null) stopSelf();
        android.widget.Toast.makeText(this,"背景音乐播放失败",android.widget.Toast.LENGTH_SHORT).show();
    }

    private void releasePlayer() {
        ready=false;
        activeTrack="";
        track=null;
        if (player!=null) { player.release(); player=null; }
    }

    @Override public void onDestroy() {
        releasePlayer();
        if (audio!=null&&focus!=null) audio.abandonAudioFocusRequest(focus);
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
