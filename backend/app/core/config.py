import os


import os

from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")
JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")

# Required by the test suite, but not by the running application.
TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL")


if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL is not set")

if not JWT_SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY is not set")
