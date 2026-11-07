"""Verification script to execute and validate all 5 Data Science notebooks.
Runs all code cells sequentially in an isolated namespace mimicking a Jupyter kernel.
"""

import sys
import json
from pathlib import Path
import nbformat

REPO_ROOT = Path(__file__).resolve().parent.parent
NOTEBOOKS_DIR = REPO_ROOT / "data-science" / "notebooks"

notebook_files = [
    "01_business_eda.ipynb",
    "02_intent_classification.ipynb",
    "03_service_duration_regression.ipynb",
    "04_service_demand_forecasting.ipynb",
    "05_sparepart_demand_forecasting.ipynb",
]

def run_notebook(nb_path: Path):
    print(f"\n{'='*70}\n[EXECUTE] Running: {nb_path.name}\n{'='*70}")
    with open(nb_path, "r", encoding="utf-8") as f:
        nb = nbformat.read(f, as_version=4)

    # Isolated namespace for the notebook run
    ns = {
        "__name__": "__main__",
        "__file__": str(nb_path),
    }
    
    # Configure non-interactive matplotlib backend
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    plt.show = lambda *args, **kwargs: None

    code_cells = [c for c in nb.cells if c.cell_type == "code"]
    for idx, cell in enumerate(code_cells, 1):
        source = cell.source
        first_line = source.strip().splitlines()[0] if source.strip() else ""
        print(f"  -> Cell {idx}/{len(code_cells)}: {first_line[:50]}...")
        try:
            exec(source, ns)
        except Exception as e:
            print(f"\n[ERROR] Cell {idx} failed in {nb_path.name}:")
            print("--- CELL CODE ---")
            print(source)
            print("--- EXCEPTION ---")
            raise e

    print(f"[SUCCESS] {nb_path.name} finished successfully ({len(code_cells)} cells).")

if __name__ == "__main__":
    for nb_name in notebook_files:
        p = NOTEBOOKS_DIR / nb_name
        assert p.exists(), f"Notebook {p} not found!"
        run_notebook(p)
    print("\n" + "="*70)
    print("[ALL NOTEBOOKS EXECUTED AND VERIFIED SUCCESSFULLY]")
    print("="*70)
