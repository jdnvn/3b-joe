BODY=$(cat)
echo "HTTP/1.1 200 OK"
echo "Content-Type: text/plain"
echo ""
echo "You sent:"
echo "$BODY"
