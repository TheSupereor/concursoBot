import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * A vacancy's region and salary can be unknown (the source did not report them). They were
 * stored as BR and 0, which read as "nationwide" and "pays nothing"; they are now nullable.
 * Recorded salaries of 0 become null, since no source reports a salary of zero. Recorded BR
 * regions are left alone: they cannot be told apart from real nationwide competitions.
 */
export class UnknownVacancyRegionAndSalary1796311011172 implements MigrationInterface {
  name = 'UnknownVacancyRegionAndSalary1796311011172';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`vacancies\` MODIFY \`region\` varchar(8) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`vacancies\` MODIFY \`salary\` decimal(10,2) NULL`,
    );
    await queryRunner.query(
      `UPDATE \`vacancies\` SET \`salary\` = NULL WHERE \`salary\` = 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE \`vacancies\` SET \`salary\` = 0 WHERE \`salary\` IS NULL`,
    );
    await queryRunner.query(
      `UPDATE \`vacancies\` SET \`region\` = 'BR' WHERE \`region\` IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`vacancies\` MODIFY \`salary\` decimal(10,2) NOT NULL DEFAULT '0.00'`,
    );
    await queryRunner.query(
      `ALTER TABLE \`vacancies\` MODIFY \`region\` varchar(8) NOT NULL`,
    );
  }
}
