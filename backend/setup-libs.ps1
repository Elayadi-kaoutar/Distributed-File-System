$ErrorActionPreference = "Stop"
$lib = Join-Path $PSScriptRoot "lib"
New-Item -ItemType Directory -Force -Path $lib | Out-Null
$base = "https://repo1.maven.org/maven2"
$jars = @(
  "com/google/code/gson/gson/2.10.1/gson-2.10.1.jar",
  "com/auth0/java-jwt/4.4.0/java-jwt-4.4.0.jar",
  "com/fasterxml/jackson/core/jackson-databind/2.15.0/jackson-databind-2.15.0.jar",
  "com/fasterxml/jackson/core/jackson-core/2.15.0/jackson-core-2.15.0.jar",
  "com/fasterxml/jackson/core/jackson-annotations/2.15.0/jackson-annotations-2.15.0.jar",
  "de/mkammerer/argon2-jvm/2.11/argon2-jvm-2.11.jar",
  "de/mkammerer/argon2-jvm-nolibs/2.11/argon2-jvm-nolibs-2.11.jar",
  "net/java/dev/jna/jna/5.13.0/jna-5.13.0.jar"
)
foreach ($j in $jars) {
  $name = Split-Path $j -Leaf
  $dest = Join-Path $lib $name
  if (-not (Test-Path $dest)) {
    Write-Host "Telechargement $name"
    Invoke-WebRequest -Uri "$base/$j" -OutFile $dest
  }
}
