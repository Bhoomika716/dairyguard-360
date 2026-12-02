import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

dotenv_path = os.path.join(os.path.dirname(__file__), ".env")
load_dotenv(dotenv_path=dotenv_path)

USE_LOCAL_DB = os.getenv("DAIRYGUARD_USE_LOCAL_DB", "").strip().lower() in ("1", "true", "yes")
DATABASE_URL = None if USE_LOCAL_DB else os.getenv("DATABASE_URL")

if DATABASE_URL:
    # Strip accidental whitespace or surrounding quotes
    clean_url = DATABASE_URL.strip().strip('"').strip("'")

    # Normalize Supabase URL to use installed psycopg2 driver for SQLAlchemy
    if clean_url.startswith("postgres://"):
        SQLALCHEMY_DATABASE_URL = "postgresql+psycopg2://" + clean_url[len("postgres://"):]
    elif clean_url.startswith("postgresql://"):
        SQLALCHEMY_DATABASE_URL = "postgresql+psycopg2://" + clean_url[len("postgresql://"):]
    else:
        SQLALCHEMY_DATABASE_URL = clean_url

    engine = create_engine(
        SQLALCHEMY_DATABASE_URL,
        pool_pre_ping=True,
        pool_recycle=300
    )
else:
    DB_PATH = os.path.join(os.path.dirname(__file__), "dairyguard.db")
    SQLALCHEMY_DATABASE_URL = f"sqlite:///{DB_PATH}"
    engine = create_engine(
        SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

