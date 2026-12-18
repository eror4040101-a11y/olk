#!/bin/sh
# Підняти номер версії всіх файлів сайту (щоб браузери не брали старі з кешу).
# Використання: sh bump-version.sh 10
v="$1"; [ -z "$v" ] && { echo "Вкажіть номер: sh bump-version.sh 10"; exit 1; }
sed -i -E "s#(\.js|\.css)\?v=[0-9]+#\1?v=$v#g" index.html js/*.js
grep -c "?v=$v" index.html js/*.js
