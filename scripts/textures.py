"""Draws the surface textures of the interface. Usage: python3 scripts/textures.py   (needs numpy and Pillow)

Every tile repeats without a seam and only darkens or lightens what lies below, so one tile serves both themes."""

from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).parent.parent / 'src' / 'textures'
N = 256
rnd = np.random.default_rng(7)
f = np.fft.fftfreq(N)
fx, fy = np.meshgrid(f, f)


def norm(a):
    a = a - a.mean()
    return a / a.std()


def noise(size, stretch=1.0, angle=0.0):
    """Soft noise with spots of about `size` pixels. It wraps around, because it is filtered in the frequency domain."""
    u = fx * np.cos(angle) + fy * np.sin(angle)
    v = -fx * np.sin(angle) + fy * np.cos(angle)
    keep = np.exp(-((u * size * stretch) ** 2 + (v * size) ** 2) * 6)
    return norm(np.fft.ifft2(np.fft.fft2(rnd.normal(size=(N, N))) * keep).real)


def fibres(count, length):
    out = np.zeros((N, N))
    for _ in range(count):
        x, y, a = *rnd.uniform(0, N, 2), rnd.uniform(0, 2 * np.pi)
        bend, tone = rnd.normal(0, 0.05), rnd.choice([-1, 1], p=[0.65, 0.35])
        for _ in range(int(rnd.uniform(0.4, 1) * length)):
            out[int(y) % N, int(x) % N] += tone
            x, y, a = x + np.cos(a), y + np.sin(a), a + bend + rnd.normal(0, 0.06)
    return out


def save(name, a, strength, levels=14):
    a = np.clip(a / 3, -1, 1)
    alpha = np.round(np.abs(a) * levels) / levels * strength * 255
    img = np.zeros((N, N, 4), np.uint8)
    img[..., :3] = np.where(a > 0, 255, 0)[..., None]
    img[..., 3] = np.round(alpha)
    img[img[..., 3] == 0] = 0
    path = OUT / f'{name}.webp'
    Image.fromarray(img).save(path, lossless=True, quality=100, method=6)
    print(name, path.stat().st_size // 1024, 'kB')


OUT.mkdir(exist_ok=True)
save('paper', 1.0 * noise(1.6) + 0.3 * noise(12) + 1.7 * fibres(110, 22), 0.07)

y, x = np.mgrid[0:N, 0:N]
over = ((x // 4 + y // 4) % 2).astype(float)
thread = np.where(over > 0, np.sin((y % 4 + 0.5) / 4 * np.pi), np.sin((x % 4 + 0.5) / 4 * np.pi))
save('cloth', 1.2 * norm(thread) + 0.4 * noise(3, 9) + 0.4 * noise(3, 9, np.pi / 2) + 0.3 * noise(1.5), 0.1)

# Leather is a skin of small rounded cells with grooves between them.
side = 34
cx, cy = np.meshgrid(np.arange(side), np.arange(side))
cx = ((cx + rnd.uniform(0.05, 0.95, cx.shape)) * N / side).ravel()
cy = ((cy + rnd.uniform(0.05, 0.95, cy.shape)) * N / side).ravel()
dx = np.abs(x[..., None] - cx)
dy = np.abs(y[..., None] - cy)
near = np.sort(np.hypot(np.minimum(dx, N - dx), np.minimum(dy, N - dy)), axis=-1)
groove = np.clip((near[..., 1] - near[..., 0]) / 3.2, 0, 1)
dome = groove + 0.5 * (np.roll(groove, (1, 1), (0, 1)) - np.roll(groove, (-1, -1), (0, 1)))
save('leather', 1.3 * norm(dome) + 0.35 * noise(1.5) + 0.3 * noise(20), 0.13)
