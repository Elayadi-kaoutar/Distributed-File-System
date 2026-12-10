#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
[ -f lib/java-jwt-4.4.0.jar ] || mvn -q dependency:copy-dependencies -DoutputDirectory=lib
rm -rf out && mkdir out
find . -name '*.java' -not -path './out/*' -not -path './target/*' > .javafiles.txt
javac -encoding UTF-8 -cp "lib/*" -d out @.javafiles.txt
rm .javafiles.txt
echo "OK: classes dans out/"