"""Calls the echo-alpha and echo-beta APIs of the i6 platform."""

import os

from i6_echo_alpha.client import EchoAlpha
from i6_echo_alpha.models import EchoStyle, ForbiddenWord, ValidationError
from i6_echo_beta.client import EchoBeta
from i6_echo_beta.models import CaseStyle

base_url = os.environ.get("I6_BASE_URL", "https://localhost:8443")

with EchoAlpha(endpoint_uri=base_url) as alpha, EchoBeta(endpoint_uri=base_url) as beta:
    # Repeat a message three times.
    reply = alpha.echo(message="hello ", repeat=3)
    print(reply.message)

    # Shout it.
    reply = alpha.echo(message="hello i6", style=EchoStyle.SHOUT)
    print(reply.message)

    # Run a text through a list of steps, applied in order.
    transformed = beta.transform(
        text="hello platform",
        steps=[
            {"replace": {"from_": "platform", "to": "i6 world"}},
            {"case": {"style": CaseStyle.UPPER}},
            {"reverse": {}},
            {"truncate": {"max_chars": 5}},
        ],
    )
    print(transformed.result)

    # Every operation has its own typed errors.
    try:
        reply = alpha.echo(message="top secret plans")
        print(reply.message)
    except ForbiddenWord as err:
        print(f'"{err.word}" is not allowed')
    except ValidationError as err:
        print(f"{err.field}: {err.reason}")
