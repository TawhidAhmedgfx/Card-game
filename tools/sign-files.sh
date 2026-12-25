#!/bin/bash
# Signs the list of files (dist/files.json) with the release key: sign-files.sh KEYSTORE ALIAS PASSWORDFILE [LINE]. Phones take a version from the phone of a friend only with this mark.
# Run it after "npm run build", then build once more. The list does not contain the mark, so it stays the same.
set -e; umask 077; T=$(mktemp -d); trap 'shred -u "$T"/* 2>/dev/null; rmdir "$T"' EXIT; unset JAVA_TOOL_OPTIONS _JAVA_OPTIONS
sed -n "${4:-1}p" "$3" | tr -d '\r\n' > "$T/pw"
keytool -importkeystore -srckeystore "$1" -srcstorepass:file "$T/pw" -srcalias "$2" -destkeystore "$T/k.p12" -deststoretype pkcs12 -deststorepass:file "$T/pw" > /dev/null 2>&1
openssl pkcs12 -in "$T/k.p12" -nodes -nocerts -passin "file:$T/pw" -out "$T/k.pem" 2>/dev/null
openssl dgst -sha256 -sign "$T/k.pem" dist/files.json | base64 -w0 > public/files.sig
openssl pkcs12 -in "$T/k.p12" -nokeys -passin "file:$T/pw" 2>/dev/null | openssl x509 -pubkey -noout > "$T/pub.pem"; base64 -d public/files.sig > "$T/s"
openssl dgst -sha256 -verify "$T/pub.pem" -signature "$T/s" dist/files.json; chmod 644 public/files.sig
