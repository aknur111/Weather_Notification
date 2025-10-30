// weather-core/.../station/WeatherStation.java
package com.example.weather.core.station;

import com.example.weather.core.model.WeatherSnapshot;
import com.example.weather.core.observer.Observer;
import com.example.weather.core.strategy.UpdateStrategy;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

public class WeatherStation {
    private final List<Observer> observers = new CopyOnWriteArrayList<>();
    private volatile UpdateStrategy strategy;
    private volatile WeatherSnapshot last;

    public WeatherStation(UpdateStrategy initial) {
        this.strategy = initial;

    }

    public WeatherSnapshot tick() {
        WeatherSnapshot snap = strategy.fetch();
        notifyAllObservers(snap);
        return snap;
    }

    public void setStrategy(UpdateStrategy s) { this.strategy = s; }
    public WeatherSnapshot getLast() {
        return last;
    }

    public void attach(Observer o){ observers.add(o); }
    public void detach(Observer o){ observers.remove(o); }

    public void updateNow() {
        WeatherSnapshot snap = strategy.fetch();
        this.last = snap;
        notifyAllObservers(snap);
    }

    private void notifyAllObservers(WeatherSnapshot snapshot){
        for (Observer o: observers) {
            try { o.update(snapshot); } catch (Exception ignored) {}
        }
    }
}
