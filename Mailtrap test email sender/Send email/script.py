import smtplib
import sys

sender = "Private Person <from@example.com>"
receiver = "A Test User <to@example.com>"

message = f"""\
Subject: Hi Mailtrap
To: {receiver}
From: {sender}

This is a test e-mail message."""

try:
    # Cleartext SMTP on port 2525, then STARTTLS
    with smtplib.SMTP("sandbox.smtp.mailtrap.io", 2525, timeout=15) as server:
        server.starttls()
        server.login("6fe9ab47f2e9b3", "3f67a9bba66eaf")
        server.sendmail(sender, receiver, message)
except Exception as e:
    print(f"Failed: {type(e).__name__}: {e}", file=sys.stderr)
    raise

print("Email sent successfully", file=sys.stderr)
print("ok")
