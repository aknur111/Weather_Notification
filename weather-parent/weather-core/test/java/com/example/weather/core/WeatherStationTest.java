package com.example.weather.core;

import com.example.weather.core.model.WeatherSnapshot;
import com.example.weather.core.station.WeatherStation;
import com.example.weather.core.strategy.UpdateStrategy;
import org.junit.jupiter.api.Test;

import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;

class WeatherStationTest {
    @Test
    void notifiesObservers() {
        UpdateStrategy s = () -> new WeatherSnapshot(null, java.util.List.of(), java.util.List.of());
        WeatherStation ws = new WeatherStation(s);
        AtomicReference<WeatherSnapshot> ref = new AtomicReference<>();
        ws.attach(ref::set);
        WeatherSnapshot snap = ws.tick();
        assertEquals(snap, ref.get());
    }
}
