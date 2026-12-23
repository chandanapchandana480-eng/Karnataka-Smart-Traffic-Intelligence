
import geopandas as gpd
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

OUTPUT_DIR = BASE_DIR / "static" / "geojson"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)


def convert_map(folder_name, output_name):

    folder = BASE_DIR / "dataset" / "boundaries" / folder_name

    shp_files = list(folder.rglob("*.shp"))

    if not shp_files:
        print(f"ERROR: No shapefile found in {folder}")
        return

    shp_file = shp_files[0]

    print(f"\nReading: {shp_file.name}")

    data = gpd.read_file(shp_file)

    print("Total features:", len(data))
    print("Available columns:", list(data.columns))

    if data.crs is None:
        print("ERROR: Coordinate system not found!")
        return

    # Convert coordinates for Leaflet
    data = data.to_crs(epsg=4326)

    # Save GeoJSON
    output_file = OUTPUT_DIR / output_name

    data.to_file(output_file, driver="GeoJSON")

    print(f"SUCCESS: {output_name} created!")


# Convert district boundaries
convert_map("districts", "districts.geojson")

# Convert taluk boundaries
convert_map("taluks", "taluks.geojson")

print("\nALL MAP CONVERSIONS FINISHED!")
