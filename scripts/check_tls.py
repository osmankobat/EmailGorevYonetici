import ssl, socket, os

print("OpenSSL:", ssl.OPENSSL_VERSION)
print("HTTPS_PROXY=", os.environ.get('HTTPS_PROXY'))
print("HTTP_PROXY=", os.environ.get('HTTP_PROXY'))

try:
    print("Attempting TLS to www.googleapis.com:443 ...")
    s = socket.create_connection(("www.googleapis.com", 443), 5)
    ctx = ssl.create_default_context()
    ss = ctx.wrap_socket(s, server_hostname="www.googleapis.com")
    print("TLS version:", ss.version())
    ss.close()
except Exception as e:
    print("TLS connect error:", repr(e))