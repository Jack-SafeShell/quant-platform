"""Check the packaged Spring Boot application without starting any services."""

from io import BytesIO
from pathlib import Path
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[2]
MODULE_CLASSES = {
    "infra": "api/logger/ApiErrorLogApiImpl.class",
    "system": "api/user/AdminUserApiImpl.class",
    "quant": "framework/QuantConfiguration.class",
}


def verify_monolith():
    with ZipFile(ROOT / "yudao-server/target/yudao-server.jar") as app:
        app.getinfo("BOOT-INF/classes/cn/iocoder/yudao/server/YudaoServerApplication.class")
        for module, entry in MODULE_CLASSES.items():
            artifact = f"yudao-module-{module}-server"
            jars = [name for name in app.namelist()
                    if name.startswith(f"BOOT-INF/lib/{artifact}-") and name.endswith(".jar")]
            if len(jars) != 1:
                raise ValueError(f"Expected one {artifact} dependency, found {jars}")
            with ZipFile(BytesIO(app.read(jars[0]))) as dependency:
                # Spring Boot loads classes from the root of each nested dependency.
                if f"cn/iocoder/yudao/module/{module}/{entry}" not in dependency.namelist():
                    raise ValueError(f"{jars[0]} lacks {entry} on its classpath")
            print(f"{artifact} classpath OK")


if __name__ == "__main__":
    verify_monolith()
