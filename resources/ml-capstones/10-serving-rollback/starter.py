class ModelRouter:
    def __init__(self, models, active_version):
        raise NotImplementedError

    def predict(self, features, shadow_version=None):
        raise NotImplementedError

    def activate(self, version):
        raise NotImplementedError

    def rollback(self):
        raise NotImplementedError
