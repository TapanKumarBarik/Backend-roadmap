class ModelRouter:
    def __init__(self, models, active_version):
        if active_version not in models:
            raise ValueError("Unknown model")
        self.models = dict(models)
        self.active = active_version
        self.previous = None

    def predict(self, features, shadow_version=None):
        result = {"version": self.active, "score": self.models[self.active](features)}
        if shadow_version is not None:
            try:
                self.models[shadow_version](features)
            except Exception:
                pass
        return result

    def activate(self, version):
        if version not in self.models:
            raise ValueError("Unknown model")
        self.previous, self.active = self.active, version

    def rollback(self):
        if self.previous is None:
            raise ValueError("No previous version")
        self.active, self.previous = self.previous, self.active
