import datetime

def create_reminder(day):
    date_str = day.strftime("%Y-%m-%d")
    from default_api import icloud_add_reminder
    reminder_title = f"Noticias IA: Agentes Autónomos ({date_str})"
    icloud_add_reminder(title=reminder_title)

# Crear recordatorios para los próximos 7 días
for i in range(7):
    day = datetime.date.today() + datetime.timedelta(days=i)
    create_reminder(day)

print("Recordatorios creados para los próximos 7 días.")