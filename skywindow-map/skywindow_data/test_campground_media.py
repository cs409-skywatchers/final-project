import csv
import io
import unittest
from zipfile import ZipFile

from campground_media import add_campground_photos, select_photos


class CampgroundPhotosTest(unittest.TestCase):
    def test_only_use_images_of_the_facility_or_its_own_campsites(self):
        def table(archive, name, columns, data):
            file = io.StringIO()
            writer = csv.writer(file)
            writer.writerow(columns.split())
            writer.writerows(data)
            archive.writestr(name + "_API_v1.csv", file.getvalue())

        def media(kind, entity, title, primary):
            return ["Image", kind, entity, title, "", "https://cdn.recreation.gov/" + title, "Ranger", primary, "true"]

        with ZipFile(io.BytesIO(), "w") as archive:
            table(archive, "Facilities", "FacilityID", [["11"], ["22"], ["33"]])
            table(archive, "Campsites", "CampsiteID FacilityID", [["11", "22"], ["52", "33"]])
            table(archive, "Media", "MediaType EntityType EntityID Title Subtitle URL Credits IsPrimary IsPreview", [
                media("Tour", "11", "Unrelated", "true"), media("Asset", "11", "Visitor map", "true"),
                media("Campsite", "11", "A campsite", "true"), media("Campsite", "52", "Other campsite", "true"),
                media("Asset", "33", "Facility entrance", "false"),
            ])
            result = select_photos(archive)
        self.assertEqual(set(result), {"22", "33"})
        self.assertEqual(result["22"]["entityType"], "campsite")
        self.assertEqual(result["33"]["caption"], "Facility entrance")
        spots = [{"_id": "atlas:" + k, "kind": "campground"} for k in ("11", "22", "33")]
        spots[1]["photos"] = [{"kind": "operator_photo", "url": "https://www.nps.gov/photo.jpg"}]
        self.assertEqual(add_campground_photos(spots, result), {"aerial": 1, "nps": 1, "ridbCampsite": 0, "ridbFacility": 1})
