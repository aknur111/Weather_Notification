package com.example.weather.web.controller;

import com.example.weather.core.station.WeatherStation;
import com.example.weather.web.push.Subscription;
import com.example.weather.web.push.WebPushNotifier;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;

@RestController
@EnableScheduling
@RequestMapping("/push")
public class PushController {
    private final WebPushNotifier push;
    private final WeatherStation station;

    public PushController(WebPushNotifier push, WeatherStation station) {
        this.push = push;
        this.station = station;
    }

    @PostMapping("/subscribe")
    public String subscribe(@RequestBody Subscription sub){
        push.subscribe(sub);
        return "ok";
    }

    @PostMapping("/unsubscribe")
    public String unsubscribe(@RequestBody Subscription sub){
        push.unsubscribe(sub);
        return "ok";
    }

    @Scheduled(cron = "0 0 9 * * *", zone = "Asia/Almaty")
    public void daily(){
        var s = station.getLast();
        if (s == null) return;
        var c = s.current();
        String title = c.locationName() + " daily weather";
        String body = Math.round(c.tempC()) + "°C, " + c.condition()
                + ", H:" + Math.round(s.daily().get(0).maxC())
                + "° L:" + Math.round(s.daily().get(0).minC());
        push.push(title, body);
    }
}
