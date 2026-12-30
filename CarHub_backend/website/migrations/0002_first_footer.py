from django.db import migrations

ABOUT = 'Experience the pinnacle of automotive luxury. Your journey to excellence starts here.'
BOTTOM = 'All rights reserved. | Designed with passion for automotive excellence'
# the old footer links went nowhere; these are pages that exist
COLUMNS = [
    ('Quick Links', [('Home', '/'), ('New cars', '/new-cars'), ('Used cars', '/used-cars'),
                     ('Accessories', '/accessories'), ('Features', '/features'), ('Contact', '/contact')]),
    ('Our Services', [('Compare cars', '/compare'), ('Book a service', '/my-vehicles'),
                      ('My purchases', '/purchases')]),
]


def create_footer(apps, schema_editor):
    FooterColumn = apps.get_model('website', 'FooterColumn')
    FooterLink = apps.get_model('website', 'FooterLink')
    apps.get_model('website', 'FooterText').objects.get_or_create(pk=1, defaults={'about': ABOUT, 'bottom': BOTTOM})
    if FooterColumn.objects.exists():
        return
    for i, (title, links) in enumerate(COLUMNS):
        column = FooterColumn.objects.create(title=title, display_order=i)
        for j, (label, url) in enumerate(links):
            FooterLink.objects.create(column=column, label=label, url=url, display_order=j)


class Migration(migrations.Migration):

    dependencies = [('website', '0001_initial')]

    operations = [migrations.RunPython(create_footer, migrations.RunPython.noop)]
