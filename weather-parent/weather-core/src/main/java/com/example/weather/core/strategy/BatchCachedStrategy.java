package com.example.weather.core.strategy;

import com.example.weather.core.model.WeatherSnapshot;

import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import java.util.concurrent.atomic.AtomicReference;

public class BatchCachedStrategy implements UpdateStrategy {
    private final UpdateStrategy delegate;
    private final Duration ttl;

    private final AtomicReference<Cache> ref = new AtomicReference<>();

    public BatchCachedStrategy(UpdateStrategy delegate, Duration ttl) {
        this.delegate = Objects.requireNonNull(delegate);
        this.ttl = Objects.requireNonNull(ttl);
    }

    @Override
    public WeatherSnapshot fetch() {
        Cache c = ref.get();
        Instant now = Instant.now();
        if (c != null && now.isBefore(c.expiresAt)) {
            return c.value;
        }
        WeatherSnapshot fresh = delegate.fetch();
        ref.set(new Cache(fresh, now.plus(ttl)));
        return fresh;
    }

    private record Cache(WeatherSnapshot value, Instant expiresAt) {}
}
