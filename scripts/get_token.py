"""Sign in to Supabase and print an access token (for testing the API with curl)."""
import getpass
import json
import sys
import urllib.request


def read_env(path):
    values = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                values[key.strip()] = value.strip()
    return values


env = read_env("backend/.env")
print("Email: ", end="", file=sys.stderr, flush=True)
email = input()
password = getpass.getpass("Password: ", stream=sys.stderr)

request = urllib.request.Request(
    f"{env['SUPABASE_URL']}/auth/v1/token?grant_type=password",
    data=json.dumps({"email": email, "password": password}).encode(),
    headers={"apikey": env["SUPABASE_ANON_KEY"], "Content-Type": "application/json"},
)
try:
    with urllib.request.urlopen(request) as response:
        print(json.load(response)["access_token"])
except Exception as error:
    print(f"Login failed: {error}", file=sys.stderr)
    sys.exit(1)
