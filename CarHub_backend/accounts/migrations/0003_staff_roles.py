from django.db import migrations

ROLES = ['Admin', 'Sales', 'Stock']


def create_roles(apps, schema_editor):
    """Create the three role groups. Staff accounts that exist already could do everything until now,
    so they become Admin; change them on the Users page afterwards."""
    Group = apps.get_model('auth', 'Group')
    User = apps.get_model('auth', 'User')
    groups = {name: Group.objects.get_or_create(name=name)[0] for name in ROLES}
    staff = User.objects.filter(is_staff=True, is_superuser=False).exclude(groups__name__in=ROLES)
    for user in staff:
        user.groups.add(groups['Admin'])


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0002_customerprofile_created_at_customerprofile_gender_and_more'),
        ('auth', '0012_alter_user_first_name_max_length'),
    ]

    operations = [migrations.RunPython(create_roles, migrations.RunPython.noop)]
