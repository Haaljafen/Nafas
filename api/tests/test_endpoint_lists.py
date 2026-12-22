"""#15 "Done when": the endpoint list in api/AGENTS.md matches contract/api-examples/README.md, and the API serves all of it."""
import re
from pathlib import Path

from fastapi.testclient import TestClient

from api.app.main import app

ROOT = Path(__file__).parents[2]
NOT_BUILT_YET: set = set()                                          # endpoints in the README the API does not serve yet
# In api/AGENTS.md but not an app endpoint in the README (system, ingest, web pages, the contact's own pages).
NOT_IN_README = {
    ("GET", "/health"), ("POST", "/ingest/iotda"), ("POST", "/contacts/optin"), ("POST", "/contacts/optout"), ("GET", "/contacts/optin"),
    ("GET", "/live/{}"), ("GET", "/live/{}/state"), ("GET", "/demo"),
}


def endpoints(text):
    """(METHOD, path) for every `METHOD /path` in backticks, with path parameters written {}."""
    found = set()
    for span in re.findall(r"`([^`]+)`", text):
        m = re.fullmatch(r"(GET|POST|PUT|DELETE) (/[^\s?]*)(\?\S*)?", span.strip())
        if m:
            found.add((m.group(1), re.sub(r"\{[^}]*\}", "{}", m.group(2))))
    return found


def table_rows(text):
    return [line for line in text.splitlines() if line.startswith("|") and "`" in line]


def cells(row):
    """The cells of a markdown table row; an escaped pipe (\\|) belongs to the cell."""
    return [c.replace("\\|", "|") for c in re.split(r"(?<!\\)\|", row)]


def readme_endpoints():
    text = (ROOT / "contract" / "api-examples" / "README.md").read_text()
    # only the first table (file | endpoint | screens), not the reason-code table or the conventions
    return endpoints("\n".join(cells(r)[2] for r in table_rows(text) if ".json" in cells(r)[1]))


def agents_endpoints():
    text = (ROOT / "api" / "AGENTS.md").read_text()
    section = text.split("## Endpoints", 1)[1]
    return endpoints("\n".join(cells(r)[1] for r in table_rows(section)))


def test_the_readme_list_is_not_empty_and_parses():
    assert len(readme_endpoints()) >= 17


def test_every_readme_endpoint_is_in_the_agents_list():
    assert readme_endpoints() <= agents_endpoints(), sorted(readme_endpoints() - agents_endpoints())


def test_the_agents_list_has_nothing_the_readme_does_not_know_except_the_known_extras():
    assert agents_endpoints() - readme_endpoints() <= NOT_IN_README, sorted(agents_endpoints() - readme_endpoints() - NOT_IN_README)


def test_the_api_serves_every_endpoint_of_the_readme():
    spec = TestClient(app).get("/openapi.json").json()["paths"]
    served = {(m.upper(), re.sub(r"\{[^}]*\}", "{}", p)) for p, methods in spec.items() for m in methods}
    assert readme_endpoints() - NOT_BUILT_YET <= served, sorted(readme_endpoints() - NOT_BUILT_YET - served)
