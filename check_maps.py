
import geopandas as gpd
from pathlib import Path

BASE = Path(__file__).resolve().parent

district_file = BASE / "dataset/boundaries/districts/District.shp"
taluk_file = BASE / "dataset/boundaries/taluks/Taluk.shp"

districts = gpd.read_file(district_file)
taluks = gpd.read_file(taluk_file)

print("TOTAL DISTRICTS:", len(districts))
print("TOTAL TALUKS:", len(taluks))

print("\nDISTRICT NAMES:")
for name in districts["KGISDistri"].dropna():
    print(name)

print("\nTALUK AND DISTRICT CONNECTION:")
for _, row in taluks.iterrows():
    print(row["KGISTalukN"], "->", row["KGISDistri"])

