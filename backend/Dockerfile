FROM eclipse-temurin:17-jdk AS build
WORKDIR /src
COPY . .
RUN mkdir out && javac -encoding UTF-8 -cp "lib/*" -d out common/*.java jsonhelper/*.java auth/*.java naming/*.java storage/*.java

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /src/out out
COPY --from=build /src/lib lib
