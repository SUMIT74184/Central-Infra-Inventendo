# syntax=docker/dockerfile:1.7
# Builds from source, so `docker compose up --build` works on a fresh clone with only Docker installed.

FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /src
COPY pom.xml .
# Dependencies are cached across builds (and shared between services) by BuildKit.
RUN --mount=type=cache,id=maven-repo,target=/root/.m2,sharing=locked mvn -B -q dependency:go-offline -DskipTests || true
COPY src ./src
RUN --mount=type=cache,id=maven-repo,target=/root/.m2,sharing=locked mvn -B -q -DskipTests package \
    && cp "$(ls target/*.jar | grep -v -- '-plain.jar' | head -n 1)" /app.jar

FROM eclipse-temurin:17-jre-alpine
RUN addgroup -S app && adduser -S app -G app
WORKDIR /app
COPY --from=build /app.jar app.jar
USER app
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
