"""The Solar System in 3D, rendered with ManimGX.

Orbits are circles in the ecliptic. Distances are compressed (square root of the
semi-major axis) and sizes are exaggerated, so all eight planets fit one frame.
Each planet keeps its true order of orbital speed: angular speed falls with the
period, but compressed (T^-0.5) so the outer planets still move on screen.
"""

import numpy as np

import manimgx as m

# name, semi-major axis (AU), period (years), radius on screen, colour
PLANETS = [
    ("Mercury", 0.39, 0.241, 0.07, "#9c9590"),
    ("Venus", 0.72, 0.615, 0.12, "#e3c27a"),
    ("Earth", 1.00, 1.000, 0.13, "#3d7bd9"),
    ("Mars", 1.52, 1.881, 0.10, "#c1502e"),
    ("Jupiter", 5.20, 11.86, 0.38, "#d2a679"),
    ("Saturn", 9.58, 29.46, 0.32, "#e8d29a"),
    ("Uranus", 19.2, 84.01, 0.22, "#8fd6e0"),
    ("Neptune", 30.1, 164.8, 0.21, "#3f62d8"),
]
SUN_RADIUS = 0.75
YEAR = 3.0  # seconds of film for one Earth orbit


def orbit_radius(au: float) -> float:
    return 1.15 + 1.35 * np.sqrt(au)


def angular_speed(period: float) -> float:
    return m.TAU / (YEAR * np.sqrt(period))


def star_field(count: int, radius: float, seed: int = 7) -> m.PMobject:
    rng = np.random.default_rng(seed)
    v = rng.normal(size=(count, 3))
    points = radius * v / np.linalg.norm(v, axis=1, keepdims=True)
    tint = rng.choice(["#ffffff", "#cfe0ff", "#ffe6c7"], size=count)
    alpha = rng.uniform(0.25, 1.0, size=count)
    rgbas = np.array([m.ManimColor(c).to_rgba() for c in tint])
    rgbas[:, 3] = alpha
    return m.PMobject(stroke_width=5).add_points(points, rgbas=rgbas)


def asteroid_belt(count: int, seed: int = 3) -> m.PMobject:
    rng = np.random.default_rng(seed)
    r = orbit_radius(rng.uniform(2.2, 3.3, size=count))
    a = rng.uniform(0, m.TAU, size=count)
    z = rng.normal(0, 0.05, size=count)
    points = np.column_stack([r * np.cos(a), r * np.sin(a), z])
    rgbas = np.tile(m.ManimColor("#8b8378").to_rgba(), (count, 1))
    rgbas[:, 3] = rng.uniform(0.35, 0.9, size=count)
    return m.PMobject(stroke_width=2.5).add_points(points, rgbas=rgbas)


class SolarSystem(m.ThreeDScene):
    def construct(self) -> None:
        self.camera.bloom = 0.08
        self.camera.tone_mapping = "agx"
        self.set_camera_orientation(phi=0, theta=-90 * m.DEGREES, zoom=0.62)

        self.add(star_field(1800, 60))
        self.add(
            m.PointLight(m.ORIGIN, "#fff4dc", intensity=40, radius=80),
            m.AmbientLight(intensity=0.06),
        )

        # The Sun: unlit paint plus a soft halo of transparent shells.
        sun = m.Sphere(radius=SUN_RADIUS, resolution=(48, 24), checkerboard_colors=False)
        sun.set_fill("#ffcc4d", opacity=1).set_stroke(width=0)
        halo = m.Group(
            *[
                m.Sphere(radius=SUN_RADIUS * k, resolution=(32, 16), checkerboard_colors=False)
                .set_fill("#ff9d2e", opacity=0.035)
                .set_stroke(width=0)
                for k in np.linspace(1.08, 1.7, 7)
            ]
        )

        orbits = m.VGroup(
            *[
                m.Circle(radius=orbit_radius(au), color="#7d8da8", stroke_width=1.6, stroke_opacity=0.45)
                for _, au, *_ in PLANETS
            ]
        )
        belt = asteroid_belt(900)

        bodies = m.Group()
        moons = m.Group()
        for name, au, period, size, colour in PLANETS:
            planet = m.Sphere(radius=size, resolution=(40, 20), checkerboard_colors=False)
            planet.set_fill(colour, opacity=1).set_stroke(width=0)
            planet.set_material(m.Material(roughness=0.75, reflectance=0.4))
            body = m.Group(planet)
            if name == "Saturn":
                ring = m.Annulus(inner_radius=size * 1.35, outer_radius=size * 2.3, stroke_width=0)
                ring.set_fill("#d9c48f", opacity=0.75)
                ring.set_material(m.Material(roughness=0.9))
                ring.rotate(27 * m.DEGREES, axis=m.RIGHT)
                body.add(ring)
            if name == "Earth":
                moon = m.Sphere(radius=0.04, resolution=(16, 8), checkerboard_colors=False)
                moon.set_fill("#cfcfcf", opacity=1).set_stroke(width=0)
                moon.set_material(m.Material(roughness=0.95))
                self._orbit_moon(moon, planet)
                moons.add(moon)
            self._orbit(body, orbit_radius(au), angular_speed(period), phase=au * 2.1)
            bodies.add(body)

        title = m.Text("The Solar System", font_size=40).to_corner(m.UL)
        note = m.Text("sizes and distances not to scale", font_size=20, color="#8b98ad")
        note.to_corner(m.DR)
        self.add_fixed_in_frame_mobjects(title, note)

        self.play(m.FadeIn(sun), m.FadeIn(halo), m.Write(title), run_time=1.5)
        self.play(m.LaggedStart(*[m.Create(o) for o in orbits], lag_ratio=0.12), run_time=2.5)
        self.play(
            m.LaggedStart(*[m.FadeIn(b, scale=0.3) for b in bodies], lag_ratio=0.1),
            m.FadeIn(moons),
            m.FadeIn(belt),
            m.FadeIn(note),
            run_time=2,
        )
        self._spin(belt, m.TAU / (YEAR * np.sqrt(4.6)))

        self.move_camera(phi=70 * m.DEGREES, theta=-60 * m.DEGREES, zoom=0.7, run_time=4)
        self.begin_ambient_camera_rotation(rate=0.12)
        self.wait(8)
        # Close-up on the inner planets, then back out.
        self.move_camera(phi=62 * m.DEGREES, zoom=1.5, run_time=3)
        self.wait(5)
        self.move_camera(phi=75 * m.DEGREES, zoom=0.7, run_time=3)
        self.wait(6)

    def _orbit(self, body: m.Mobject, radius: float, omega: float, phase: float) -> None:
        def place(mob: m.Mobject) -> None:
            a = phase + omega * self.time
            mob.move_to([radius * np.cos(a), radius * np.sin(a), 0])

        body.add_updater(place)
        place(body)

    def _orbit_moon(self, moon: m.Mobject, earth: m.Mobject) -> None:
        def place(mob: m.Mobject) -> None:
            a = m.TAU * self.time / (YEAR * 0.0748 * 4)  # sidereal month, slowed 4x
            mob.move_to(earth.get_center() + 0.26 * np.array([np.cos(a), np.sin(a), 0]))

        moon.add_updater(place)

    def _spin(self, mob: m.Mobject, omega: float) -> None:
        turned = [0.0]

        def turn(target: m.Mobject) -> None:
            angle = omega * self.time
            target.rotate(angle - turned[0], axis=m.OUT, about_point=m.ORIGIN)
            turned[0] = angle

        turned[0] = omega * self.time
        mob.add_updater(turn)
