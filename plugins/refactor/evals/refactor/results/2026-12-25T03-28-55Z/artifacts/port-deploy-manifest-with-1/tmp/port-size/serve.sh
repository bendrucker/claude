main=$1 port=$2
MAX_BODY=5MB PORT=$port bun "$main" serve & pid=$!
for _ in $(seq 50); do curl -s --noproxy '*' -o /dev/null "http://127.0.0.1:$port" && break; read -t 0.1 <> <(:); done
for n in 5242880 5242881; do head -c $n /dev/zero | curl -s --noproxy '*' -o /dev/null -w "$n %{http_code}\n" --data-binary @- "http://127.0.0.1:$port"; done
kill $pid
