#!/bin/bash
# Script de ejecución de Quarkus
# La configuración está en src/main/resources/application.properties

is_windows=false
case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    is_windows=true
    ;;
esac

if [ "$is_windows" = false ]; then
  if [ -f "./gradlew" ]; then
    chmod +x ./gradlew
    if command -v dos2unix >/dev/null 2>&1; then
      dos2unix ./gradlew
    fi
  fi
fi

echo "Iniciando Quarkus..."
echo ""
echo "Puerto: 9013"
echo "OAuth2: Google configurado en application.properties"
echo "Redirect URI: https://jbrowser.jakdev.com/api/auth/google/callback"
echo ""

# Ejecutar Quarkus en modo desarrollo
if [ "$is_windows" = true ]; then
  ./gradlew.bat quarkusDev
else
  ./gradlew quarkusDev
fi

echo ""
echo "Aplicación detenida"
