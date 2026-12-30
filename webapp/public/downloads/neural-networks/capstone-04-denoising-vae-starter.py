"""Capstone 04 Starter: Denoising Autoencoder and Beta-VAE in PyTorch.

Build two unsupervised pipelines in PyTorch:
  1. Convolutional Denoising Autoencoder (CDAE) with composite corruption
     (Gaussian + Bernoulli masking + salt-and-pepper) and channels_last layout.
  2. Beta-VAE with clamped log_var ([-20, 20]), cyclical KL annealing,
     active-unit telemetry, and Spherical Linear Interpolation (SLERP).

Dependencies:
    - numpy (required)
    - torch (required)

Compute:
    CPU-only for smoke tests and SLERP geometry checks.

Run:
    python capstone-04-denoising-vae-starter.py
"""

from __future__ import annotations

import math
from typing import Tuple

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

SEED = 42
LATENT_DIM = 16


def set_seed(seed: int = SEED) -> None:
    np.random.seed(seed)
    torch.manual_seed(seed)


def inject_composite_noise(
    x: torch.Tensor,
    gauss_std: float = 0.2,
    mask_prob: float = 0.15,
    sp_prob: float = 0.05,
) -> torch.Tensor:
    """Apply Gaussian jitter, Bernoulli pixel masking, and salt-and-pepper impulses."""
    noisy = x + torch.randn_like(x) * gauss_std
    keep_mask = (torch.rand_like(x) > mask_prob).float()
    noisy = noisy * keep_mask
    sp_rand = torch.rand_like(x)
    noisy = torch.where(sp_rand < sp_prob * 0.5, torch.zeros_like(noisy), noisy)
    noisy = torch.where(sp_rand > 1.0 - sp_prob * 0.5, torch.ones_like(noisy), noisy)
    return torch.clamp(noisy, 0.0, 1.0)


def snr_db(clean: torch.Tensor, estimate: torch.Tensor) -> float:
    """Compute Signal-to-Noise Ratio in decibels."""
    signal_power = (clean**2).sum().item()
    noise_power = ((clean - estimate) ** 2).sum().item()
    return 10.0 * math.log10(max(signal_power, 1e-12) / max(noise_power, 1e-12))


class ConvDenoisingAutoencoder(nn.Module):
    """Strided Conv2D encoder + transposed Conv2D decoder for 28x28 restoration."""

    def __init__(self, latent_dim: int = LATENT_DIM) -> None:
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Conv2d(1, 16, kernel_size=3, stride=2, padding=1),
            nn.ReLU(inplace=True),
            nn.Conv2d(16, 32, kernel_size=3, stride=2, padding=1),
            nn.ReLU(inplace=True),
            nn.Flatten(),
            nn.Linear(32 * 7 * 7, latent_dim),
        )
        self.decoder_fc = nn.Linear(latent_dim, 32 * 7 * 7)
        self.decoder_conv = nn.Sequential(
            nn.ConvTranspose2d(32, 16, kernel_size=4, stride=2, padding=1),
            nn.ReLU(inplace=True),
            nn.ConvTranspose2d(16, 1, kernel_size=4, stride=2, padding=1),
            nn.Sigmoid(),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        z = self.encoder(x)
        h = F.relu(self.decoder_fc(z)).view(-1, 32, 7, 7)
        return self.decoder_conv(h)


class BetaVAE(nn.Module):
    """Convolutional Beta-VAE with clamped log_var for numerical stability."""

    def __init__(self, latent_dim: int = LATENT_DIM) -> None:
        super().__init__()
        self.conv_enc = nn.Sequential(
            nn.Conv2d(1, 16, kernel_size=3, stride=2, padding=1),
            nn.ReLU(inplace=True),
            nn.Conv2d(16, 32, kernel_size=3, stride=2, padding=1),
            nn.ReLU(inplace=True),
            nn.Flatten(),
        )
        self.fc_mu = nn.Linear(32 * 7 * 7, latent_dim)
        self.fc_logvar = nn.Linear(32 * 7 * 7, latent_dim)
        self.decoder_fc = nn.Linear(latent_dim, 32 * 7 * 7)
        self.decoder_conv = nn.Sequential(
            nn.ConvTranspose2d(32, 16, kernel_size=4, stride=2, padding=1),
            nn.ReLU(inplace=True),
            nn.ConvTranspose2d(16, 1, kernel_size=4, stride=2, padding=1),
            nn.Sigmoid(),
        )

    def encode(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        h = self.conv_enc(x)
        mu = self.fc_mu(h)
        # Clamp log_var to [-20, 20] to prevent exp() overflow under AMP/FP16.
        log_var = torch.clamp(self.fc_logvar(h), min=-20.0, max=20.0)
        return mu, log_var

    def reparameterize(self, mu: torch.Tensor, log_var: torch.Tensor) -> torch.Tensor:
        std = torch.exp(0.5 * log_var)
        return mu + std * torch.randn_like(std)

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        mu, log_var = self.encode(x)
        z = self.reparameterize(mu, log_var)
        h = F.relu(self.decoder_fc(z)).view(-1, 32, 7, 7)
        return self.decoder_conv(h), mu, log_var


def cyclical_beta(step: int, period: int = 100, ramp_ratio: float = 0.5, beta_max: float = 4.0) -> float:
    """Cyclical KL annealing schedule to prevent early posterior collapse."""
    tau = (step % period) / float(period)
    return beta_max * (tau / ramp_ratio) if tau <= ramp_ratio else beta_max


def slerp(z1: torch.Tensor, z2: torch.Tensor, t: float) -> torch.Tensor:
    """Spherical Linear Interpolation preserving hypersphere radius."""
    # TODO: Handle collinear edge case (sin(omega) ~ 0) with LERP fallback.
    n1 = z1.norm(p=2)
    n2 = z2.norm(p=2)
    u1 = z1 / torch.clamp(n1, min=1e-8)
    u2 = z2 / torch.clamp(n2, min=1e-8)
    dot = torch.clamp(torch.dot(u1, u2), -1.0 + 1e-7, 1.0 - 1e-7)
    omega = torch.acos(dot)
    sin_omega = torch.sin(omega)
    if sin_omega.abs().item() < 1e-6:
        return (1.0 - t) * z1 + t * z2
    target_norm = (1.0 - t) * n1 + t * n2
    unit_interp = (torch.sin((1.0 - t) * omega) / sin_omega) * u1 + (
        torch.sin(t * omega) / sin_omega
    ) * u2
    return target_norm * unit_interp


def main() -> None:
    set_seed(SEED)
    x_clean = torch.rand(32, 1, 28, 28).to(memory_format=torch.channels_last)
    x_noisy = inject_composite_noise(x_clean)

    # 1. CDAE smoke test
    cdae = ConvDenoisingAutoencoder().to(memory_format=torch.channels_last)
    x_restored = cdae(x_noisy)
    assert x_restored.shape == x_clean.shape

    # 2. Beta-VAE ELBO smoke test
    vae = BetaVAE()
    x_hat, mu, log_var = vae(x_clean)
    recon = F.mse_loss(x_hat, x_clean, reduction="sum") / x_clean.size(0)
    kl = -0.5 * torch.sum(1.0 + log_var - mu.pow(2) - log_var.exp()) / x_clean.size(0)
    elbo_loss = recon + cyclical_beta(step=25) * kl
    assert torch.isfinite(elbo_loss), "Beta-VAE ELBO produced NaN/Inf."

    # 3. SLERP norm preservation check on R = sqrt(d) shell
    d = 64
    radius = math.sqrt(d)
    z1 = torch.randn(d)
    z2 = torch.randn(d)
    z1 = z1 / z1.norm(p=2) * radius
    z2 = z2 / z2.norm(p=2) * radius
    z_mid = slerp(z1, z2, t=0.5)
    assert abs(z_mid.norm(p=2).item() - radius) < 1e-5, "SLERP failed norm preservation."

    print(
        f"[PASS] CDAE noisy SNR={snr_db(x_clean, x_noisy):.2f}dB, "
        f"Beta-VAE ELBO={elbo_loss.item():.2f}, SLERP ||z_0.5||={z_mid.norm(p=2).item():.4f} (R={radius:.4f})"
    )


if __name__ == "__main__":
    main()
