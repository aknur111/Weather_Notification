package com.example.weather.web.push;

import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.PushService;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.jose4j.lang.JoseException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.security.GeneralSecurityException;
import java.security.Security;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;

@Service
public class WebPushNotifier {
    private final Set<Subscription> subs = ConcurrentHashMap.newKeySet();
    private final PushService svc;

    public WebPushNotifier(
            @Value("${vapid.public}") String pub,
            @Value("${vapid.private}") String priv,
            @Value("${vapid.subject:mailto:admin@example.com}") String subject
    ) {
        Security.addProvider(new BouncyCastleProvider());
        PushService tmp;
        try {
            tmp = new PushService();
            tmp.setPublicKey(pub);
            tmp.setPrivateKey(priv);
            tmp.setSubject(subject);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to init WebPush", e);
        }
        this.svc = tmp;
    }

    public void subscribe(Subscription s){ subs.add(s); }
    public void unsubscribe(Subscription s){ subs.remove(s); }

    public void push(String title, String body){
        String payload = "{\"title\":\""+title+"\",\"body\":\""+body+"\"}";
        for (Subscription s : subs) {
            try {
                Notification n = new Notification(s.endpoint(), s.keys().p256dh(), s.keys().auth(), payload.getBytes());
                svc.send(n);
            } catch (GeneralSecurityException | IOException | JoseException | ExecutionException | InterruptedException e) {
            } catch (Exception e) {
            }
        }
    }
}
