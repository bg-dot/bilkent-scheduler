# ders_sections.py

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select, WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import TimeoutException
from bs4 import BeautifulSoup
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options


from datetime import datetime
import time

HAFTA_SIRASI = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]

def gun_hesaplama(num):
    return HAFTA_SIRASI[num - 1] if 1 <= num <= len(HAFTA_SIRASI) else "Bilinmeyen Gün"

def donem_kodu(donem, yil, ay):
    """STARS dönem kodu, akademik yılın BAŞLADIĞI yılı kullanır:
    2026 Fall = 20261, 2027 Spring = 20262, 2027 Summer = 20263."""
    if donem == 1:    # Fall: Temmuz-Aralık bu yılın, Ocak-Şubat geçen yılın Fall'u
        baslangic = yil if ay >= 7 else yil - 1
    elif donem == 2:  # Spring: Aralık'ta gelecek Spring (bu yıl), diğer aylarda geçen yıl
        baslangic = yil if ay == 12 else yil - 1
    else:             # Summer: her zaman geçen yıl başlayan akademik yılın yazı
        baslangic = yil - 1
    return f"{baslangic}{donem}"

def kullanicidan_donem_secimi():
    simdi = datetime.now()
    yil, ay = simdi.year, simdi.month

    if 3 <= ay <= 6:
        secenekler = [(2, "Spring"), (3, "Summer")]
    elif 7 <= ay <= 11:
        secenekler = [(3, "Summer"), (1, "Fall")]
    else:
        secenekler = [(1, "Fall"), (2, "Spring")]

    print("Lütfen Bakmak İstediğiniz Dönemi Seçiniz:")
    for i, (_, ad) in enumerate(secenekler, 1):
        print(f"[{i}]-{ad}")
    secim = input("Seçim: ").strip()
    donem = secenekler[0][0] if secim == "1" else secenekler[1][0]
    return donem_kodu(donem, yil, ay)

def dersi_sec_ve_saatleri_getir(browser, course_code, lesson_code, semester_code):
    ders_bulundu = False
    wait = WebDriverWait(browser, 5)
    dersin_sections = []

    rows = browser.find_elements(By.CLASS_NAME, "scrollingContent")[0].find_elements(By.TAG_NAME, "tr")

    for row in rows:
        if row.get_attribute("id") == lesson_code:
            ders_bulundu = True
            row.click()
            time.sleep(1)
            tbody = wait.until(EC.presence_of_element_located((By.ID, "sections")))
            sections = tbody.find_elements(By.TAG_NAME, "tr")[1:-1]

            for i, _ in enumerate(sections, start=1):
                syllabus_url = f"https://stars.bilkent.edu.tr/syllabus/view/{course_code}/{lesson_code[-3:]}/{semester_code}?section={i}"
                browser.get(syllabus_url)
                # Selenium'un zaten yüklediği sayfayı kullan; aynı sayfayı requests ile ikinci kez çekme.
                parser = BeautifulSoup(browser.page_source, "html.parser")

                try:
                    instructor = browser.find_element(By.XPATH, "/html/body/div/table/tbody/tr[1]/td/div[6]").text
                except:
                    instructor = "Bilinmiyor"

                tablo = parser.find("div", class_="RollOverTable")
                if tablo is None or tablo.find("tbody") is None:
                    print(f"Section {i} için ders saatleri okunamadı, atlanıyor.")
                    continue
                lecture_hours = tablo.find("tbody").find_all("tr")
                section_schedule = []

                for row in lecture_hours[:14]:
                    tds = row.find_all("td")
                    for idx, td in enumerate(tds):
                        cls = td.get("class")
                        if cls in [["cl_ders_DY"], ["cl_lab_LL"]]:
                            saat_info = tds[0].string
                            gun_info = idx
                            event = "ders" if cls == ["cl_ders_DY"] else "lab"
                            section_schedule.append({gun_hesaplama(gun_info): (event, saat_info)})

                dersin_sections.append({
                    "course": lesson_code,
                    "section": i,
                    "instructor": instructor,
                    "times": section_schedule
                })

                time.sleep(1)
            break

    if not ders_bulundu:
        print("Öyle Bir Ders Bulunamadı...")

    return dersin_sections



def main(semester_code):
    course_code = input("Please Enter the Department: ").upper()
    url = f"https://stars.bilkent.edu.tr/homepage/offerings.php?COURSE_CODE={course_code}&SEMESTER={semester_code}"
    options = Options()
    options.add_argument("--log-level=3")  # INFO=0, WARNING=1, LOG_ERROR=2, LOG_FATAL=3
    service = Service(log_path='NUL')  # Windows'ta konsola log bastırma
    browser = webdriver.Chrome(service=service, options=options)
    browser.get(url)
    try:
        Select(browser.find_element(By.ID, "SEMESTER")).select_by_value(semester_code)
        time.sleep(5)
    except:
        print("Dönem seçimi yapılamadı.")
        browser.quit()
        return []

    try:
        wait = WebDriverWait(browser, 5)
        tbody = wait.until(EC.presence_of_element_located((By.CLASS_NAME, "scrollingContent")))
        rows = tbody.find_elements(By.TAG_NAME, "tr")
    except TimeoutException:
        print("Baktığınız Departmanın Offeringsleri Hala Açılmamıştır...")
        browser.quit()
        return []

    print("\nBu Dönem Açılan Dersler:")
    for row in rows:
        print(f"Course ID: {row.get_attribute('id')} | Title: {row.get_attribute('title')}")

    lesson_code = input("\nLütfen Almak İstediğiniz Dersin Kodunu Giriniz: ")
    dersler = dersi_sec_ve_saatleri_getir(browser, course_code, lesson_code, semester_code)

    browser.quit()
    return dersler
