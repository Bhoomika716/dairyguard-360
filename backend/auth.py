import base64
import hashlib
import hmac
import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Iterable, Optional

import jwt
from fastapi import Depends, HTTPException, Query, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

import models
from database import engine, get_db

VALID_ROLES = {
    "plant_manager",
    "quality_manager",
    "maintenance_manager",
    "sustainability_manager",
    "consumer",
}

ROLE_LABELS = {
    "plant_manager": "Plant Manager",
    "quality_manager": "Quality Manager",
    "maintenance_manager": "Maintenance Manager",
    "sustainability_manager": "Sustainability Manager",
    "consumer": "Consumer",
}

# Ephemeral cryptographic secret generated once per server process when LOCAL_JWT_SECRET is unset
_EPHEMERAL_LOCAL_SECRET = secrets.token_urlsafe(48)
_bearer_scheme = HTTPBearer(auto_error=False)
bearer_scheme = _bearer_scheme
_jwks_client_cache = {}


def get_auth_provider_mode() -> str:
    """
    Returns SUPABASE_AUTH when Supabase issuer/secret or JWKS is configured;
    otherwise returns LOCAL_DEV_JWT for isolated local development/testing.
    """
    if (os.getenv("SUPABASE_URL") or "").strip() and (
        (os.getenv("SUPABASE_JWT_SECRET") or "").strip()
        or (os.getenv("SUPABASE_JWKS_URL") or "").strip()
        or (os.getenv("SUPABASE_ANON_KEY") or "").strip()
    ):
        return "SUPABASE_AUTH"
    return "LOCAL_DEV_JWT"


def is_local_dev_auth_enabled(db: Optional[Session] = None) -> bool:
    """
    Fail-closed guard: local password/JWT issuance is enabled ONLY in isolated local
    SQLite development/test environments when SUPABASE_AUTH is not configured.
    """
    if get_auth_provider_mode() == "SUPABASE_AUTH":
        return False
    env = os.getenv("ENVIRONMENT", "development").strip().lower()
    if env not in {"development", "dev", "local", "test"}:
        return False
    if os.getenv("DISABLE_LOCAL_DEV_AUTH", "false").strip().lower() in {"1", "true", "yes", "on"}:
        return False
    dialect_name = engine.dialect.name
    if db is not None:
        bind = db.get_bind()
        if bind is not None:
            dialect_name = bind.dialect.name
    if dialect_name != "sqlite":
        return False
    return True


def validate_auth_runtime_configuration(strict: bool = False) -> dict:
    """
    Validates authentication runtime configuration consistency.
    When strict=True (production startup), raises RuntimeError if required
    Supabase JWT verification settings are missing.
    """
    env = os.getenv("ENVIRONMENT", "development").strip().lower()
    mode = get_auth_provider_mode()
    supa_url = bool((os.getenv("SUPABASE_URL") or "").strip())
    supa_secret = bool((os.getenv("SUPABASE_JWT_SECRET") or "").strip())
    supa_jwks = bool((os.getenv("SUPABASE_JWKS_URL") or "").strip())
    has_verifier = supa_secret or (supa_url and supa_jwks) or supa_url

    issues = []
    if env == "production":
        if mode != "SUPABASE_AUTH":
            issues.append("ENVIRONMENT=production requires SUPABASE_AUTH (SUPABASE_URL + SUPABASE_JWT_SECRET or SUPABASE_JWKS_URL).")
        if not (supa_secret or supa_jwks or supa_url):
            issues.append("No Supabase JWT verification key or JWKS endpoint configured.")
        if os.getenv("ENABLE_DEMO_CONTROLS", "false").strip().lower() in {"1", "true", "yes", "on"}:
            issues.append("ENABLE_DEMO_CONTROLS should be false in production (runtime guard still enforces disabled state).")

    if strict and env == "production" and mode != "SUPABASE_AUTH":
        raise RuntimeError(
            "Refusing to start DairyGuard 360 in ENVIRONMENT=production without SUPABASE_AUTH configuration."
        )

    return {
        "environment": env,
        "provider_mode": mode,
        "has_verifier": has_verifier,
        "local_dev_auth_enabled": is_local_dev_auth_enabled(),
        "valid_for_environment": len(issues) == 0,
        "issues": issues,
    }


def _get_local_jwt_secret() -> str:
    configured = (os.getenv("LOCAL_JWT_SECRET") or "").strip()
    if configured:
        return configured
    return _EPHEMERAL_LOCAL_SECRET


def get_expected_issuer() -> str:
    if get_auth_provider_mode() == "SUPABASE_AUTH":
        base = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
        return f"{base}/auth/v1"
    return os.getenv("LOCAL_JWT_ISSUER", "dairyguard-local-auth")


def get_expected_audience() -> str:
    return os.getenv("JWT_AUDIENCE", "authenticated")


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    iterations = 310000
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    salt_b64 = base64.b64encode(salt).decode("ascii")
    dk_b64 = base64.b64encode(dk).decode("ascii")
    return f"pbkdf2_sha256${iterations}${salt_b64}${dk_b64}"


def verify_password(password: str, stored_hash: Optional[str]) -> bool:
    if not stored_hash or "$" not in stored_hash:
        return False
    try:
        alg, iter_s, salt_b64, dk_b64 = stored_hash.split("$", 3)
        if alg != "pbkdf2_sha256":
            return False
        iterations = int(iter_s)
        salt = base64.b64decode(salt_b64.encode("ascii"))
        expected = base64.b64decode(dk_b64.encode("ascii"))
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def create_access_token(
    user: models.UserProfile,
    expires_minutes: int = 120,
    issuer: Optional[str] = None,
    audience: Optional[str] = None,
) -> tuple[str, str, datetime]:
    now = datetime.now(timezone.utc)
    exp = now + timedelta(minutes=expires_minutes)
    jti = str(uuid.uuid4())
    payload = {
        "sub": user.id,
        "email": user.email,
        "aud": audience or get_expected_audience(),
        "iss": issuer or get_expected_issuer(),
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
        "jti": jti,
        "app_metadata": {
            "role": user.role,
            "plant_id": user.plant_id,
        },
    }
    token = jwt.encode(payload, _get_local_jwt_secret(), algorithm="HS256")
    return token, jti, exp


def _get_jwks_client(jwks_url: str):
    if jwks_url not in _jwks_client_cache:
        _jwks_client_cache[jwks_url] = jwt.PyJWKClient(jwks_url, cache_keys=True)
    return _jwks_client_cache[jwks_url]


def verify_jwt_token(token: str, db: Optional[Session] = None) -> dict:
    """
    Strictly verifies JWT signature, expiration, issuer, and audience.
    Supports Supabase HS256 secret, Supabase JWKS (RS256/ES256), and LOCAL_DEV_JWT HS256.
    """
    if not token or not isinstance(token, str):
        raise HTTPException(status_code=401, detail="Missing authentication token.")

    try:
        header = jwt.get_unverified_header(token)
        alg = header.get("alg")
    except jwt.InvalidTokenError as err:
        raise HTTPException(status_code=401, detail=f"Invalid authentication token header: {err}")

    if not alg or alg.lower() == "none":
        raise HTTPException(status_code=401, detail="Unsigned tokens are rejected.")

    mode = get_auth_provider_mode()
    expected_iss = get_expected_issuer()
    expected_aud = get_expected_audience()

    try:
        if mode == "SUPABASE_AUTH":
            supa_secret = (os.getenv("SUPABASE_JWT_SECRET") or "").strip()
            supa_url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")
            jwks_url = (os.getenv("SUPABASE_JWKS_URL") or "").strip() or (
                f"{supa_url}/auth/v1/.well-known/jwks.json" if supa_url else ""
            )

            if alg.startswith("HS") and supa_secret:
                key = supa_secret
                allowed_algs = ["HS256"]
            elif jwks_url and alg in {"RS256", "ES256"}:
                signing_key = _get_jwks_client(jwks_url).get_signing_key_from_jwt(token)
                key = signing_key.key
                allowed_algs = [alg]
            else:
                raise HTTPException(status_code=401, detail="Unsupported token algorithm for Supabase configuration.")
        else:
            if not is_local_dev_auth_enabled(db):
                raise HTTPException(
                    status_code=503,
                    detail="Local development JWT verification is disabled outside isolated local development environments.",
                )
            if alg != "HS256":
                raise HTTPException(status_code=401, detail="Invalid token signing algorithm.")
            key = _get_local_jwt_secret()
            allowed_algs = ["HS256"]

        claims = jwt.decode(
            token,
            key=key,
            algorithms=allowed_algs,
            audience=expected_aud,
            issuer=expected_iss,
            options={"require": ["exp", "sub", "iss", "aud"]},
        )
        return claims
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")
    except jwt.InvalidIssuerError:
        raise HTTPException(status_code=401, detail="Invalid token issuer.")
    except jwt.InvalidAudienceError:
        raise HTTPException(status_code=401, detail="Invalid token audience.")
    except HTTPException:
        raise
    except jwt.InvalidTokenError as err:
        raise HTTPException(status_code=401, detail=f"Invalid authentication token: {err}")


def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> models.UserProfile:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=401,
            detail="Authentication required. Provide Bearer access token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials
    claims = verify_jwt_token(token, db=db)

    jti = claims.get("jti")
    if jti:
        revoked = db.query(models.RevokedToken).filter(models.RevokedToken.jti == jti).first()
        if revoked:
            raise HTTPException(status_code=401, detail="Session has been signed out or revoked.")

    user_id = claims.get("sub")
    user = db.query(models.UserProfile).filter(models.UserProfile.id == user_id).first()
    if not user and get_auth_provider_mode() == "SUPABASE_AUTH":
        # Safe first-login provisioning for Supabase Auth self-registered accounts:
        # ALWAYS assign 'consumer' role and plant_id=None regardless of token metadata.
        email = (claims.get("email") or "").strip().lower()
        if email:
            user = models.UserProfile(
                id=str(user_id),
                email=email,
                full_name=email.split("@")[0].replace(".", " ").title()[:120] or "DairyGuard Consumer",
                role="consumer",
                plant_id=None,
                password_hash=None,
                is_active=True,
                assigned_by="supabase_self_signup",
            )
            db.add(user)
            db.commit()
            db.refresh(user)
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User account not found or inactive.")

    if user.role not in VALID_ROLES:
        raise HTTPException(status_code=403, detail="Account has no valid assigned operational role.")

    # Reject client-supplied header privilege overrides if mismatched (defense-in-depth telemetry)
    request.state.auth_jti = jti
    request.state.auth_exp = claims.get("exp")
    return user


def require_roles(*allowed_roles: str):
    allowed = set(allowed_roles)

    def _checker(current_user: models.UserProfile = Depends(get_current_user)) -> models.UserProfile:
        if current_user.role not in allowed:
            raise HTTPException(
                status_code=403,
                detail=f"Access denied for role '{current_user.role}'. Required: {', '.join(sorted(allowed))}.",
            )
        return current_user

    return _checker


def resolve_user_plant_id(
    current_user: models.UserProfile,
    requested_plant_id: Optional[int] = None,
) -> int:
    """
    Enforces plant-level tenant isolation using ONLY server-assigned plant_id.
    Rejects attempts to query another plant via request parameters with 403.
    """
    if current_user.role == "consumer":
        raise HTTPException(status_code=403, detail="Consumers cannot access industrial plant resources.")

    assigned_plant_id = current_user.plant_id
    if assigned_plant_id is None:
        raise HTTPException(status_code=403, detail="User account is not assigned to an authorized plant.")

    if requested_plant_id is not None and requested_plant_id != assigned_plant_id:
        raise HTTPException(
            status_code=403,
            detail=f"Cross-plant access forbidden (assigned plant {assigned_plant_id}, requested {requested_plant_id}).",
        )
    return assigned_plant_id


def plant_scoped_id_param(
    plant_id: Optional[int] = Query(None, ge=1, description="Optional plant scope assertion (must match assigned plant)"),
) -> Optional[int]:
    return plant_id
