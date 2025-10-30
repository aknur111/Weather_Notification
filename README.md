1.	Build & start
2.	mvn -q -DskipTests package
3.	java -jar weather-web/target/weather-web-*.jar
      App runs on http://localhost:8080.
4.	Open the UI
      The page loads /api/last and then subscribes to /events (SSE). You’ll see live updates when the station ticks.
5.	Switch strategies at runtime
6.	curl -X POST http://localhost:8080/api/strategy/realtime
7.	curl -X POST http://localhost:8080/api/strategy/batch
8.	curl -X POST http://localhost:8080/api/strategy/manual
9.	Manual push
10.	curl -X POST http://localhost:8080/api/manual \
11.	  -H 'Content-Type: application/json' \
12.	  -d '{"current":{"locationName":"Manual","tempC":5,"condition":"Rain","uvIndex":0.5}}'
         The station ticks; observers fire; the UI updates immediately.
13.	Automatic ticking (batch style)
       Enabled by TickScheduler (e.g., every 30s). Each tick fetches via the currently selected strategy and notifies observers.
14.	Notification-on-change (browser)
       o	Click “Notify now” once to grant permission.
       o	(Optional rule) show a notification in app.js when SSE delivers a snapshot that crosses a threshold (e.g., rain starts, temp change > 3°C).
       This demonstrates “subscribers receive weather updates”.
