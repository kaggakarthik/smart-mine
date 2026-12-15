# Smart Mine Transportation & Heavy Vehicle Logistics Management System

## Project Folder Structure

```
.
├── server.ts                          # Live Express + WebSocket (ws) + Vite full-stack server
├── server/
│   ├── auth.ts                        # Scrypt hashing, HMAC Bearer tokens, auth middleware
│   ├── db.ts                          # 9-table smart_mine_db relational SQLite store & seed data
│   ├── routes.ts                      # REST APIs for vehicles, routes, scheduling, conflicts, analytics
│   └── simulation.ts                  # Periodic Vehicle Simulation Service (WebSocket telemetry)
├── src/
│   ├── domain/
│   │   ├── scheduling.ts              # Rule-based intelligent scheduling & conflict detection engine
│   │   └── scheduling.test.ts         # Deterministic unit tests (node:test)
│   ├── components/                    # Modular React + Chart.js admin dashboard panels
│   └── types/mine.ts                  # Shared domain types
└── deliverables/
    ├── mysql/smart_mine_db.sql        # MySQL 8 DDL + foreign keys + sample records
    ├── postman/smart_mine_postman_collection.json
    └── spring-boot-backend/           # Complete Java 17 Spring Boot 3 reference backend
        ├── pom.xml
        └── src/main/java/com/minefleet/
            ├── SmartMineApplication.java
            ├── config/SecurityConfig.java
            ├── config/WebSocketConfig.java
            ├── controller/FleetController.java
            ├── controller/SchedulingController.java
            ├── entity/HeavyVehicle.java
            ├── entity/MineRoute.java
            ├── entity/TransportationRequest.java
            ├── entity/TransportationSchedule.java
            ├── entity/RouteConflict.java
            ├── repository/HeavyVehicleRepository.java
            ├── repository/MineRouteRepository.java
            ├── repository/TransportationScheduleRepository.java
            └── service/IntelligentSchedulingService.java
```

## Running the Live Web Application (Port 3000)

```bash
npm install
npm run dev
```

On first visit, initialize the administrator account via the setup form (or configure `ADMIN_PASSCODE` in `.env`).

## Running the Java Spring Boot + MySQL 8 Backend

1. Open **MySQL Workbench** and execute `deliverables/mysql/smart_mine_db.sql`.
2. Update `deliverables/spring-boot-backend/src/main/resources/application.properties` with your MySQL username/password (`SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`).
3. Build and start the Spring Boot service:

```bash
cd deliverables/spring-boot-backend
mvn spring-boot:run
```

4. Import `deliverables/postman/smart_mine_postman_collection.json` into Postman to verify REST endpoints.
