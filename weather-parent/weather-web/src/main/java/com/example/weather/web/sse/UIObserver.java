package com.example.weather.web.sse;

import com.example.weather.core.model.WeatherSnapshot;
import com.example.weather.core.observer.Observer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class UIObserver implements Observer {

    private final SseHub sseHub;

    @Override
    public void update(WeatherSnapshot snapshot) {
        sseHub.broadcast(snapshot);
        log.debug("UIObserver pushed snapshot to SSE");
    }
}
